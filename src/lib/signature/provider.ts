/**
 * Contrato para provedores de assinatura eletrônica (Fase 4).
 *
 * Implementado hoje: "INTERNAL_ACCEPT" — aceite eletrônico simples dentro da plataforma
 * (ver signAcceptAction), com evidências: usuário autenticado, sessão, IP, user-agent,
 * data/hora e hash SHA-256 do PDF. NÃO é assinatura digital ICP-Brasil.
 *
 * Para integrar Clicksign, ZapSign, DocuSign ou provedor ICP-Brasil, implemente esta
 * interface em src/lib/signature/<provedor>.ts, registre em PROVIDERS e exponha um
 * webhook em /api/webhooks/<provedor> que valide a assinatura HMAC do provedor e
 * atualize Signature.status/signedAt/evidence. Ver docs/INTEGRACOES.md.
 */
export type SignerInput = { name: string; email: string; role: "PARTICIPANTE" | "INSTRUTOR" | "RESPONSAVEL" };

export interface SignatureProvider {
  readonly id: string;
  /** Envia o PDF ao provedor e retorna o identificador externo do envelope/documento. */
  createEnvelope(input: { documentName: string; pdf: Buffer; signers: SignerInput[] }): Promise<{ externalId: string }>;
  /** Baixa o documento assinado (com a assinatura aplicada pelo provedor). */
  downloadSigned(externalId: string): Promise<Buffer>;
  /** Valida a autenticidade do webhook recebido (HMAC/assinatura do provedor). */
  verifyWebhook(headers: Headers, rawBody: string): boolean;
}

export const PROVIDERS: Record<string, SignatureProvider> = {};

export function getProvider(id: string): SignatureProvider {
  const p = PROVIDERS[id];
  if (!p) throw new Error(`Provedor de assinatura "${id}" não está configurado nesta instalação.`);
  return p;
}
