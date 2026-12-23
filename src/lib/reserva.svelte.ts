import { getServico, BUFFER_MIN, type Servico } from './mock';

// Regra de negócio: um agendamento tem NO MÁXIMO UM item que inclua lavagem.
// Escolher um item com lavagem troca o anterior; desmarcar o substituto restaura o original.
type Substituicao = { substituido: string; por: string };

const incluiLavagem = (id: string) => getServico(id)?.incluiLavagem === true;

class Reserva {
  principalId = $state<string | null>(null);
  extras = $state<string[]>([]);
  // item que saiu da lista porque o novo já inclui a lavagem (para restaurar ao desmarcar)
  substituicao = $state<Substituicao | null>(null);
  data = $state<string | null>(null);
  hora = $state<string | null>(null);

  get principal(): Servico | undefined {
    return this.principalId ? getServico(this.principalId) : undefined;
  }

  // Serviço que o cliente escolheu na tela (antes de qualquer troca): base das sugestões
  get principalOriginalId(): string | null {
    return this.substituicao && this.principalId === this.substituicao.por
      ? this.substituicao.substituido
      : this.principalId;
  }

  get itens(): Servico[] {
    const lista = [this.principal, ...this.extras.map(getServico)];
    return lista.filter((s): s is Servico => !!s);
  }

  get avulso() {
    return this.principal?.avulso ?? false;
  }

  get duracaoTotal() {
    return this.itens.reduce((soma, s) => soma + s.duracao, 0);
  }

  get slotTotal() {
    return this.duracaoTotal + BUFFER_MIN;
  }

  get subtotal() {
    return this.itens.reduce((soma, s) => soma + s.preco, 0);
  }

  // Sem desconto por enquanto: o total do agendamento é a soma exata dos preços do catálogo
  // (o firestore.rules exige total == soma dos itens). Desconto de nível/plano precisa de servidor.
  get total() {
    return this.itens.reduce((soma, s) => soma + s.precoCentavos, 0) / 100;
  }

  // Item de lavagem que a sugestão `id` substituiria (undefined se não há conflito)
  conflitoDe(id: string): Servico | undefined {
    if (!incluiLavagem(id)) return undefined;
    return this.itens.find((s) => s.id !== id && s.incluiLavagem);
  }

  // Diferença líquida em centavos de adicionar `id` (já descontando o item que ele substitui)
  diferencaCentavos(id: string): number {
    const novo = getServico(id);
    if (!novo) return 0;
    return novo.precoCentavos - (this.conflitoDe(id)?.precoCentavos ?? 0);
  }

  escolher(id: string) {
    this.principalId = id;
    this.extras = [];
    this.substituicao = null;
    this.data = null;
    this.hora = null;
  }

  alternarExtra(id: string) {
    this.hora = null;
    const sub = this.substituicao;

    // Desmarcar o substituto: o item original volta ao mesmo lugar; os outros extras ficam como estão
    if (sub && sub.por === id) {
      if (this.principalId === id) this.principalId = sub.substituido;
      else this.extras = this.extras.map((e) => (e === id ? sub.substituido : e));
      this.substituicao = null;
      return;
    }

    if (this.extras.includes(id)) {
      this.extras = this.extras.filter((e) => e !== id);
      return;
    }

    const velho = incluiLavagem(id) ? this.conflitoDe(id) : undefined;
    if (!velho) {
      this.extras = [...this.extras, id];
      return;
    }

    // O novo item ocupa o lugar do que já incluía a lavagem (principal ou extra)
    const original = sub && sub.por === velho.id ? sub.substituido : velho.id;
    if (this.principalId === velho.id) {
      this.principalId = id;
      this.extras = this.extras.filter((e) => e !== id);
    } else {
      this.extras = this.extras.map((e) => (e === velho.id ? id : e));
    }
    // Garante o limite mesmo se o estado vier com mais de um (remove os demais itens de lavagem)
    this.extras = this.extras.filter((e) => e === id || !incluiLavagem(e));
    this.substituicao = { substituido: original, por: id };
  }

  reiniciar() {
    this.principalId = null;
    this.extras = [];
    this.substituicao = null;
    this.data = null;
    this.hora = null;
  }
}

export const reserva = new Reserva();
