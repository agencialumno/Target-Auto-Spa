// Regra: um agendamento tem no máximo UM item que inclua lavagem (lavagem avulsa OU combo "+ Lavagem Geral").
// A fonte é o campo `incluiLavagem` do documento em /servicos. Enquanto o catálogo publicado não tem o campo
// (documentos antigos), vale esta lista padrão, que espelha src/lib/catalogo-base.ts (há teste de consistência).
export const IDS_COM_LAVAGEM = ['eco01', 'eco02', 'eco03', 'eco04', 'eco05', 'eco06', 'eco07', 'eco09', 'eco10'];

export const MSG_LAVAGEM_DUPLICADA = 'Este pedido tem lavagem duplicada. Remova a lavagem avulsa ou o combo.';

export function incluiLavagem(id, doc) {
  if (typeof doc?.incluiLavagem === 'boolean') return doc.incluiLavagem;
  return IDS_COM_LAVAGEM.includes(id);
}

// itens: [{ id, doc }] -> quantos incluem lavagem
export const contarLavagens = (itens) => itens.filter((i) => incluiLavagem(i.id, i.doc)).length;

// Pedido gravado com 2+ itens de lavagem? Devolve o relatório ou null.
// Valor correto = total - (todas as lavagens exceto a mais cara, que fica: é o combo que já inclui a lavagem).
export function analisarDuplicada(ag, docsServico = new Map()) {
  const itens = Array.isArray(ag?.itens) ? ag.itens : [];
  const lavagens = itens.filter((i) => incluiLavagem(i.servicoId, docsServico.get(i.servicoId)));
  if (lavagens.length < 2) return null;
  const manter = lavagens.reduce((a, b) => (b.precoCentavos > a.precoCentavos ? b : a));
  const sobra = lavagens.filter((i) => i !== manter).reduce((s, i) => s + (i.precoCentavos || 0), 0);
  return {
    itens: itens.map((i) => `${i.servicoId} (${i.nome}, ${(i.precoCentavos / 100).toFixed(2)})`),
    mantem: manter.servicoId,
    totalCentavos: ag.total,
    corretoCentavos: ag.total - sobra
  };
}
