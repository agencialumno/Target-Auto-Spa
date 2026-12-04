import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithCredential,
  reauthenticateWithCredential,
  EmailAuthProvider,
  GoogleAuthProvider,
  OAuthProvider,
  signOut,
  onAuthStateChanged,
  type User,
} from "firebase/auth";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  limit,
  getDocs,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { depuracao } from "./debug.svelte";
import { invoke } from "@tauri-apps/api/core";
import { gerarNonce, sha256Hex } from "./nonce";
import { erroApple, erroGoogle, mensagemErroApple, mensagemErroGoogle, traduzErro } from "./auth-erros";
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from "./config";
import { resumoToken } from "./jwt";
import { normalizarNome } from "./condominio";
import { registrarAtividade } from "./atividades";

// iOS usa o client ID "iOS"; Android (fluxo nativo) usa o client ID "Aplicativo da Web"
function clientIdGoogle(): string {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  return /iPhone|iPad|iPod/i.test(ua) ? GOOGLE_IOS_CLIENT_ID : GOOGLE_WEB_CLIENT_ID;
}

const TIMEOUT_MS = 15000;

// Evita o botão preso em "Aguarde..." quando o Firebase nunca responde
function comTimeout<T>(promessa: Promise<T>, etapa: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject({ code: `timeout/${etapa}` }), TIMEOUT_MS);
    promessa.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

export type Papel = "cliente" | "gerente" | "funcionario" | "admin";

export type Perfil = {
  nome: string;
  email: string;
  role: Papel;
  condominioId: string | null;
};

class Auth {
  usuario = $state<User | null>(null);
  perfil = $state<Perfil | null>(null);
  carregando = $state(true);
  erro = $state("");

  constructor() {
    onAuthStateChanged(auth, async (user) => {
      this.usuario = user;
      if (user) {
        this.perfil = await this.buscarPerfil(user.uid);
        this.registrarLoginAdmin(user);
      } else {
        this.perfil = null;
      }
      this.carregando = false;
    });
  }

  // Login de admin no log, em melhor esforço: só se o login é recente (não sessão restaurada) e uma vez por sessão
  private registrarLoginAdmin(user: User) {
    if (this.perfil?.role !== "admin") return;
    try {
      const quando = Date.parse(user.metadata.lastSignInTime ?? "");
      const chave = `atv-login-${user.uid}-${quando}`;
      if (!Number.isFinite(quando) || Date.now() - quando > 2 * 60_000 || sessionStorage.getItem(chave)) return;
      sessionStorage.setItem(chave, "1");
    } catch {
      return;
    }
    void registrarAtividade({ acao: "login_admin", alvoId: user.uid }, "admin");
  }

  private async buscarPerfil(uid: string): Promise<Perfil | null> {
    const ref = doc(db, "users", uid);
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() as Perfil) : null;
  }

  async cadastrar(nome: string, email: string, senha: string) {
    this.erro = "";
    try {
      depuracao.registrar("cadastrar: criando conta");
      const cred = await comTimeout(
        createUserWithEmailAndPassword(auth, email, senha),
        "criar-conta",
      );
      depuracao.registrar("cadastrar: conta criada, gravando perfil");
      await comTimeout(
        setDoc(doc(db, "users", cred.user.uid), {
          nome,
          email,
          role: "cliente",
          condominioId: null,
        }),
        "gravar-perfil",
      );
      this.perfil = await comTimeout(this.buscarPerfil(cred.user.uid), "ler-perfil");
      depuracao.registrar("cadastrar: ok");
    } catch (e: any) {
      this.erro = traduzErro(e?.code);
      depuracao.registrar(`erro: ${e?.code ?? ""} ${e?.message ?? ""}`);
      throw e;
    }
  }

  async entrar(email: string, senha: string) {
    this.erro = "";
    try {
      depuracao.registrar("entrar: enviando credenciais");
      await comTimeout(signInWithEmailAndPassword(auth, email, senha), "entrar");
      depuracao.registrar("entrar: ok");
    } catch (e: any) {
      this.erro = traduzErro(e?.code);
      depuracao.registrar(`erro: ${e?.code ?? ""} ${e?.message ?? ""}`);
      throw e;
    }
  }

  // Google nativo (plugin tauri-plugin-google-auth, iOS e Android): o plugin devolve o idToken e o
  // app o entrega ao Firebase com GoogleAuthProvider.credential() + signInWithCredential().
  async entrarComGoogle() {
    this.erro = "";
    try {
      const credencial = await this.credencialGoogle();
      const cred = await comTimeout(
        signInWithCredential(auth, credencial),
        "google",
      );
      // Usuário novo vira cliente sem condomínio (o firestore.rules exige); existente não é alterado
      await comTimeout(this.garantirPerfil(cred.user), "google-perfil");
      depuracao.registrar("google: ok");
    } catch (e: any) {
      const codigo = erroGoogle(e);
      this.erro = mensagemErroGoogle(codigo);
      depuracao.registrar(`erro google: ${codigo} ${e?.message ?? e}`);
      throw e;
    }
  }

  // "Sign in with Apple" nativo (plugin tauri-plugin-sign-in-with-apple, só iOS):
  // a Apple recebe o SHA-256 do nonce e o Firebase recebe o nonce original.
  async entrarComApple() {
    this.erro = "";
    try {
      const { credencial, apple } = await this.credencialApple();
      const cred = await comTimeout(
        signInWithCredential(auth, credencial),
        "apple",
      );
      // A Apple só informa o nome na primeira autorização
      const nome = [apple.givenName, apple.familyName]
        .filter(Boolean)
        .join(" ")
        .trim();
      await comTimeout(this.garantirPerfil(cred.user, nome), "apple-perfil");
      depuracao.registrar("apple: ok");
    } catch (e: any) {
      const codigo = erroApple(e);
      this.erro = mensagemErroApple(codigo);
      depuracao.registrar(`erro apple: ${codigo} ${e?.message ?? e}`);
      throw e;
    }
  }

  // Folha nativa do Google (plugin): devolve a credencial do Firebase
  private async credencialGoogle() {
    const clientId = clientIdGoogle();
    if (!clientId) throw { code: "google/nao-configurado" };
    depuracao.registrar("google: abrindo login nativo");

    // Sem timeout aqui: a pessoa pode demorar escolhendo a conta
    const google = await invoke<{
      idToken?: string | null;
      accessToken?: string | null;
    }>("plugin:google-auth|sign_in", {
      payload: { clientId, scopes: ["openid", "email", "profile"] },
    });
    if (!google.idToken) throw { code: "google/sem-token" };

    const r = resumoToken(google.idToken);
    depuracao.registrar(`google token: aud=${r.aud} iss=${r.iss}`);

    const credencial = GoogleAuthProvider.credential(
      google.idToken,
      google.accessToken ?? undefined,
    );
    return credencial;
  }

  // Folha nativa da Apple: devolve a credencial e a resposta (nome e authorizationCode)
  private async credencialApple() {
    const rawNonce = gerarNonce();
    const nonce = await sha256Hex(rawNonce);
    depuracao.registrar("apple: abrindo folha nativa");

    // Sem timeout aqui: a pessoa pode demorar na folha da Apple
    const apple = await invoke<{
      identityToken: string | null;
      givenName: string | null;
      familyName: string | null;
      authorizationCode?: string;
    }>("plugin:sign-in-with-apple|get_apple_id_credential", {
      payload: { scope: ["fullName", "email"], nonce },
    });
    if (!apple.identityToken) {
      throw { code: "apple/sem-token" };
    }

    // Campos não secretos do token (aud deve ser o bundle ID); só aparece no painel de depuração
    const r = resumoToken(apple.identityToken);
    depuracao.registrar(`apple token: aud=${r.aud} iss=${r.iss}`);

    const credencial = new OAuthProvider("apple.com").credential({
      idToken: apple.identityToken,
      rawNonce,
    });
    return { credencial, apple };
  }

  // Como a pessoa prova de novo quem é (antes de excluir a conta)
  metodoReautenticacao(): "senha" | "google" | "apple" {
    const ids = this.usuario?.providerData?.map((p) => p.providerId) ?? [];
    const ios = typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (ids.includes("apple.com") && ios) return "apple";
    if (ids.includes("password")) return "senha";
    return ids.includes("apple.com") ? "apple" : "google";
  }

  async reautenticar(senha?: string): Promise<{ appleCode?: string }> {
    const user = this.usuario;
    if (!user) throw new Error("Sessão expirada. Entre novamente.");
    const metodo = this.metodoReautenticacao();
    try {
      let appleCode: string | undefined;
      let credencial;
      if (metodo === "senha") credencial = EmailAuthProvider.credential(user.email ?? "", senha ?? "");
      else if (metodo === "google") credencial = await this.credencialGoogle();
      else {
        const r = await this.credencialApple();
        credencial = r.credencial;
        appleCode = r.apple.authorizationCode;
      }
      await comTimeout(reauthenticateWithCredential(user, credencial), "confirmar");
      // Token novo: o servidor exige login recente
      await comTimeout(user.getIdToken(true), "confirmar");
      return { appleCode };
    } catch (e: any) {
      const codigo = metodo === "google" ? erroGoogle(e) : metodo === "apple" ? erroApple(e) : e?.code;
      depuracao.registrar(`erro ao confirmar identidade: ${codigo}`);
      throw new Error(metodo === "google" ? mensagemErroGoogle(codigo) : metodo === "apple" ? mensagemErroApple(codigo) : traduzErro(codigo));
    }
  }

  // Google/Apple podem ser o primeiro login: cria o perfil de cliente se ainda não existir
  private async garantirPerfil(user: User, nomeInformado = "") {
    const existente = await this.buscarPerfil(user.uid);
    if (!existente) {
      await setDoc(doc(db, "users", user.uid), {
        nome: nomeInformado || user.displayName || "Cliente",
        email: user.email ?? "",
        role: "cliente",
        condominioId: null,
      });
    }
    this.perfil = await this.buscarPerfil(user.uid);
  }

  async sair() {
    await signOut(auth);
    // Limpa já, sem esperar o onAuthStateChanged: quem navega para "/" logo depois do
    // sair() não pode ainda enxergar o usuário e o perfil antigos
    this.usuario = null;
    this.perfil = null;
    this.erro = "";
  }

  // Busca o condomínio pelo nome normalizado (mesma função do cadastro no painel admin) e vincula ao usuário logado
  async entrarNoCondominio(
    nomeBuscado: string,
  ): Promise<"ok" | "nao-encontrado"> {
    if (!this.usuario) throw new Error("Não autenticado");
    const nomeNormalizado = normalizarNome(nomeBuscado);
    const q = query(
      collection(db, "condominios"),
      where("nomeNormalizado", "==", nomeNormalizado),
      limit(1),
    );
    const snap = await getDocs(q);

    // Segurança: só vincula a condomínio que existe em `condominios`. O firestore.rules também
    // exige isso (e só permite definir uma vez), então um nome inventado seria negado pelo servidor.
    if (snap.empty) return "nao-encontrado";

    const condominioId = snap.docs[0].id;
    await updateDoc(doc(db, "users", this.usuario.uid), { condominioId });
    this.perfil = await this.buscarPerfil(this.usuario.uid);
    return "ok";
  }
}

export const authStore = new Auth();
