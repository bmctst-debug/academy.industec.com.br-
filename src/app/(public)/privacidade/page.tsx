import { ValidateShell } from "@/components/public-shell";

export const metadata = { title: "Política de privacidade" };

export default function Page() {
  return (
    <ValidateShell>
      <article className="card prose-lesson p-8 text-sm text-slate-700">
        <h1 className="text-2xl font-bold">Política de privacidade</h1>
        <p className="mt-2 rounded-lg bg-warn-50 p-3 text-xs text-amber-900">
          Modelo-base para revisão jurídica. Antes da operação, a Industec deve revisar este texto com seu encarregado (DPO) e assessoria jurídica, ajustando controlador, bases legais e prazos de retenção.
        </p>
        <h2>1. Dados tratados</h2>
        <p>Nome, e-mail corporativo, matrícula, CPF (armazenado criptografado e exibido apenas mascarado), vínculo com empresa/contrato/função, registros de acesso, progresso, resultados de avaliações e certificados.</p>
        <h2>2. Finalidades e bases legais</h2>
        <ul>
          <li>Gestão de capacitação e comprovação de treinamentos exigidos por normas de segurança e saúde no trabalho — cumprimento de obrigação legal ou regulatória (LGPD, art. 7º, II).</li>
          <li>Execução do contrato de trabalho/prestação de serviços (art. 7º, V).</li>
          <li>Segurança da plataforma e prevenção a fraudes, por meio de logs de auditoria (art. 7º, IX).</li>
        </ul>
        <h2>3. Compartilhamento</h2>
        <p>Os dados ficam isolados por empresa. Gestores acessam somente colaboradores dos contratos sob sua responsabilidade. A página pública de validação exibe apenas o nome parcialmente mascarado e dados do treinamento.</p>
        <h2>4. Retenção</h2>
        <p>Registros de capacitação e certificados são mantidos pelo prazo necessário para comprovação junto a órgãos fiscalizadores e clientes, conforme política de retenção definida pela empresa. Findo o prazo, os dados são excluídos ou anonimizados.</p>
        <h2>5. Direitos do titular</h2>
        <p>O titular pode solicitar confirmação, acesso, correção, anonimização ou eliminação, observadas as obrigações legais de guarda, pelo canal do encarregado de dados da empresa.</p>
        <h2>6. Segurança</h2>
        <p>Criptografia em trânsito (HTTPS), senhas com hash bcrypt, CPF criptografado (AES-256-GCM), controle de acesso por perfil, sessões com expiração, bloqueio por tentativas e trilha de auditoria imutável.</p>
      </article>
    </ValidateShell>
  );
}
