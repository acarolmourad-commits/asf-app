/* Membership card language. The card/auth payload, QR targets and callback URLs are unchanged. */
(() => {
  'use strict';
  const key = 'asf-card-ui-language';
  const explicit = new URLSearchParams(location.search).get('lang');
  let selected = explicit;
  try {
    if (explicit === 'en' || explicit === 'pt') localStorage.setItem(key, explicit);
    else selected = localStorage.getItem(key);
  } catch (_) { /* Explicit language still works without storage. */ }
  const english = selected === 'en';
  if (english) document.documentElement.lang = 'en';
  const ui = {
  "Cadastro e Carteirinha — ASF": "Membership card registration | ASF",
  "Cadastre-se na ASF e emita sua carteirinha digital. Dados cadastrais destinados ao controle interno da associação, sem lista pública.": "Register with ASF to get your digital membership card. Registration details are for ASF’s internal records and are not listed publicly.",
  "Navegação ASF": "ASF navigation",
  "Logo ASF": "ASF logo",
  "← Voltar ao app": "← Back to ASF",
  "Uma comunidade. Muitas ondas.": "One community. Many waves.",
  "Sua carteirinha.": "Your membership card.",
  "Sua conexão com a ASF.": "Your connection to ASF.",
  "Faça parte da nossa rede. Cadastre seus dados e receba sua carteirinha digital para acompanhar os próximos capítulos do surf feminino.": "Join the ASF community. Register for a digital membership card and be part of what’s next for women’s surfing.",
  "Carteirinha ASF gratuita — sem taxa de emissão.": "The ASF membership card is free. There is no issuance fee.",
  "Já é associada?": "Already a member?",
  "Recupere sua carteirinha aqui": "Recover your card",
  "se perdeu o arquivo ou esqueceu de salvá-lo.": "if you lost the image or forgot to save it.",
  "Ver a carteirinha salva neste dispositivo": "View the card saved on this device",
  "Etapas do cadastro": "Registration steps",
  "Preencha seus dados": "Enter your details",
  "Confirme o cadastro": "Confirm your registration",
  "Baixe a carteirinha": "Download your card",
  "Mais que uma carteirinha.": "More than a membership card.",
  "Um mar de conexões.": "A community in and out of the water.",
  "Sua identidade digital na comunidade ASF, com acesso a condições especiais já confirmadas com parceiros.": "Your digital ASF ID gives you access to confirmed offers from ASF partners.",
  "Sua Carteirinha ASF": "Your ASF membership card",
  "Digital, pessoal e pronta para baixar": "Your personal, downloadable digital card",
  "Primeira validade: 1 ano": "Initially valid for one year",
  "Cadastro sem lista pública": "No public member list",
  "Seus dados ficam no controle interno da associação.": "Your information is kept in the association’s internal records.",
  "Carteirinha digital": "Digital membership card",
  "Baixe o PNG e leve sua identidade ASF com você.": "Download the PNG and keep your ASF card handy.",
  "Benefícios para associadas": "Member benefits",
  "Consulte condições confirmadas e regras de utilização em": "See confirmed offers and how to use them in",
  "benefícios ASF": "ASF member benefits",
  "O cadastro é confirmado no Supabase antes da emissão. A página não publica registros de outras usuárias.": "Registration is confirmed in Supabase before a card is issued. This page does not publish other members’ records.",
  "Crie seu cadastro": "Register with ASF",
  "Campos com * são obrigatórios": "Fields marked * are required",
  "Preencha com atenção. Seu cadastro é destinado ao controle interno da ASF — sem lista pública de usuárias.": "Check your details before submitting. Registration is for ASF’s internal records. There is no public member list.",
  "Identificação": "Personal details",
  "Nome completo *": "Full name *",
  "E-mail *": "Email address *",
  "Use sempre o mesmo e-mail. Enviaremos um link de confirmação para comprovar que você controla esse endereço antes de emitir ou renovar sua carteirinha.": "Use the same email address each time. Before issuing or renewing your card, we’ll send a confirmation link to verify that you control the address. The confirmation email may be in Portuguese.",
  "Sua conexão com o surf": "Your surfing profile",
  "Nome de surfista / apelido": "Surf name or nickname",
  "Nível no surf *": "Surf experience *",
  "Selecione": "Select a level",
  "Iniciante": "Beginner",
  "Intermediária": "Intermediate",
  "Avançada": "Advanced",
  "Praia do coração": "Favorite beach",
  "Cidade / UF": "City / state or region",
  "@seuperfil": "@yourhandle",
  "Consentimento e emissão": "Consent and card issuance",
  "Autorizo o armazenamento dos dados preenchidos, número e validade da carteirinha no cadastro interno ASF, conforme a": "I authorize ASF to store the information entered here, my card number and its expiry date in ASF’s internal register, as described in the",
  "Política de Privacidade": "Privacy Policy (in Portuguese)",
  ". Meu e-mail será representado por um hash no registro de carteirinhas. Os dados não serão publicados em uma lista de usuárias.": ". My email address will be represented by a hash in the card register. The information will not be published in a member list.",
  "Cadastrar e emitir minha carteirinha": "Register and get my membership card",
  "Primeira emissão válida por 1 ano. Se já houver cadastro com o mesmo e-mail, o servidor mantém o número e a validade vigente; a renovação segue a regra existente da ASF.": "The first card is valid for one year. If you already registered with the same email address, the server keeps your current card number and expiry date. ASF’s existing renewal rules apply.",
  "Sua carteirinha": "Your membership card",
  "A foto opcional fica somente neste dispositivo. Consulte os": "The optional photo stays on this device. See the",
  "benefícios confirmados para associadas ASF": "confirmed benefits for ASF members",
  ". O QR verifica situação e validade, sem nome ou contatos.": ". The QR code checks card status and validity without showing your name or contact details.",
  "Voltar ao cadastro": "Return to registration",
  "Ative o JavaScript para registrar seu cadastro e emitir a carteirinha.": "Enable JavaScript to register and get your membership card.",
  "Controle de cadastros reservado à equipe interna ·": "Registration records are restricted to the ASF team ·",
  "Privacidade": "Privacy (in Portuguese)",
  "Recuperar carteirinha — ASF": "Recover your membership card | ASF",
  "Recupere sua carteirinha 🪪": "Recover your membership card 🪪",
  "Esqueceu de salvar ou perdeu a imagem? Confirme o e-mail cadastrado na ASF para localizar sua carteirinha original. Nenhuma nova emissão será criada.": "Did you lose the image or forget to save it? Confirm the email address you registered with ASF to find your original card. This does not issue a new card.",
  "E-mail cadastrado na ASF": "Email address registered with ASF",
  "voce@exemplo.com": "you@example.com",
  "Enviar link seguro": "Send a secure link",
  "Você receberá um link de confirmação. A recuperação só será liberada após validar o endereço de e-mail.": "You’ll receive a confirmation link. You can recover your card only after verifying your email address. The confirmation email may be in Portuguese.",
  "Verificar a situação da carteirinha": "Check your card status (opens in Portuguese)",
  "QR Code de verificação da carteirinha": "Membership card verification QR code",
  "Baixar carteirinha PNG": "Download membership card (PNG)",
  "Ver benefícios": "View member benefits",
  "Esta é a carteirinha já registrada na ASF. O número e o histórico foram preservados.": "This is your existing ASF membership card. Your card number and record have not changed.",
  "Não tem mais acesso ao e-mail cadastrado?": "No longer have access to your registered email address?",
  "Fale com a equipe ASF": "Contact the ASF team",
  "para uma recuperação assistida.": "for help recovering your card.",
  "Voltar à página da carteirinha": "Back to membership card registration",
  "Início": "ASF home",
  "Alterar o idioma recarrega a página. Escolha antes de preencher.": "Changing the language reloads the page. Choose a language before entering your details.",
  "Ative o JavaScript para recuperar sua carteirinha.": "Enable JavaScript to recover your membership card."
};
  const messages = {
  "Não foi possível carregar a emissão. Atualize a página para tentar novamente.": "We couldn’t load card registration. Refresh the page to try again.",
  "Seus dados foram recuperados com segurança. A confirmação do e-mail foi concluída? Toque em “Concluir emissão” para finalizar o cadastro.": "Your details were restored. If you confirmed your email, select “Finish registration” to get your card.",
  "Concluir emissão": "Finish registration",
  "E-mail confirmado! Seus dados estão preservados. Toque em “Concluir emissão” para gerar sua carteirinha.": "Email confirmed. Your details were saved. Select “Finish registration” to get your card.",
  "A sessão autenticada pertence a outro e-mail. Use o mesmo endereço informado no cadastro.": "You’re signed in with a different email address. Use the same address you entered for registration.",
  "Este link de confirmação expirou ou não pôde ser validado. Confira os dados e solicite um novo link com o mesmo e-mail. Abra o link mais recente neste mesmo navegador.": "This confirmation link has expired or couldn’t be verified. Check your details, request a new link with the same email address, and open the latest link in this browser.",
  "Cadastro confirmado. Baixe o PNG: este navegador não permitiu salvar a cópia local.": "Registration confirmed. Download the PNG because this browser did not allow a local copy to be saved.",
  "Confira seus dados e envie novamente. O servidor mantém a mesma carteirinha para o e-mail informado.": "Check your details and submit again. The server keeps the same card for the registered email address.",
  "Confira seu nome e selecione seu nível.": "Check your name and select your surf experience level.",
  "Registrando no Supabase…": "Registering with Supabase…",
  "Aguarde a confirmação do cadastro.": "Waiting for registration confirmation.",
  "Cadastro atualizado. Mesma carteirinha, com validade mantida até ": "Registration updated. The same card is valid until ",
  "Cadastro confirmado e carteirinha renovada até ": "Registration confirmed and your card was renewed until ",
  "Cadastro confirmado no Supabase. Carteirinha emitida até ": "Registration confirmed in Supabase. Your card is valid until ",
  "Este navegador não conseguiu guardar seus dados temporariamente. Não solicitamos um novo e-mail de confirmação nesta tentativa. Abra a página no Safari ou Chrome, fora do navegador de outro aplicativo e do modo anônimo, e tente com o mesmo e-mail.": "This browser couldn’t save your details temporarily. We didn’t request a new confirmation email. Open the page in Safari or Chrome, outside in-app and private browsing, and try the same email address.",
  "Enviamos um link de confirmação para ": "We sent a confirmation link to ",
  ". Abra sua caixa de entrada, clique no link e volte a esta página para concluir o cadastro.": ". Open your inbox, follow the link, and return to this page to finish registering.",
  "O limite temporário de tentativas foi atingido. Aguarde antes de pedir outro link. Se já recebeu um e-mail da ASF, tente usar o link mais recente.": "Too many attempts. Wait before requesting another link. If you already received an ASF email, use the most recent link.",
  "A sessão autenticada pertence a outro e-mail. Entre com o mesmo endereço informado no cadastro.": "You’re signed in with a different email address. Sign in with the same address you entered for registration.",
  "Não foi possível confirmar o cadastro. Nenhuma carteirinha será exibida sem confirmação do Supabase. Tente novamente com o mesmo e-mail.": "We couldn’t confirm your registration. No card will be shown without confirmation from Supabase. Try again with the same email address.",
  "Não foi possível carregar a confirmação por e-mail. Atualize a página para tentar novamente.": "We couldn’t load email confirmation. Refresh the page to try again.",
  "Nenhuma carteirinha foi localizada para este e-mail.": "No membership card was found for this email address.",
  "Associada ASF": "ASF member",
  "Validade: ": "Valid until: ",
  "✓ Carteirinha ativa": "✓ Active membership card",
  "Carteirinha localizada · regularização necessária": "Card found · membership needs attention",
  "Carteirinha recuperada. Você pode baixar a imagem com o QR de verificação.": "Your card was recovered. You can download the image with its verification QR code.",
  "Carteirinha recuperada. A imagem está disponível sem QR. Para consultar a situação, use o link de verificação.": "Your card was recovered. The download is available without a QR code. Use the verification link to check the card status.",
  "Enviando…": "Sending…",
  "Abra o link de confirmação enviado ao e-mail informado. A carteirinha aparecerá na página aberta pelo link.": "Open the confirmation link sent to your email address. Your card will appear on the page opened by the link.",
  "Não foi possível iniciar a recuperação. Tente novamente.": "We couldn’t start recovery. Try again.",
  "Válida até ": "Valid until ",
  "Este link de confirmação expirou ou já foi usado. Solicite outro link com seu e-mail cadastrado.": "This confirmation link has expired or has already been used. Request another link with your registered email address.",
  "Não foi possível confirmar este link. Solicite outro link com seu e-mail cadastrado.": "We couldn’t verify this link. Request another link with your registered email address.",
  "Não foi possível recuperar a carteirinha.": "We couldn’t recover your membership card.",
  "O limite temporário de tentativas foi atingido. Aguarde antes de pedir outro link.": "Too many attempts. Wait before requesting another link.",
  "Nº da associada": "Member number",
  "Associada desde ": "Member since ",
  " · Válida até ": " · Valid until ",
  "QR de verificação ASF confirmada": "ASF verification QR code (opens in Portuguese)",
  "QR após confirmação": "QR after confirmation",
  "⚪ Carteirinha local — ainda não confirmada pela ASF": "⚪ Local card. Not yet confirmed by ASF.",
  "🔴 Expirada — clique em ✏️ Editar e salve para renovar": "🔴 Expired. Select Edit and save to renew.",
  "🟡 Expira em ": "🟡 Expires in ",
  " dias — já pode renovar em ✏️ Editar": " days. Select Edit to renew.",
  "🟢 ASF confirmou validade até ": "🟢 Validated by ASF until ",
  "⬇️ Baixar PNG": "⬇️ Download PNG",
  "Trocar foto": "Change photo",
  "Adicionar foto": "Add photo",
  "✏️ Editar": "✏️ Edit",
  "Registro ASF confirmado. O QR verifica a situação sem mostrar nome ou contatos.": "ASF registration confirmed. The QR code verifies status without showing your name or contact details.",
  "Esta é uma versão local e não comprova associação ativa. Para obter confirmação e QR verificável, edite e autorize o registro ASF; é necessária conexão.": "This is a local card and does not prove active membership. To get confirmation and a verifiable QR code, edit your card and authorize registration with ASF. An internet connection is required.",
  "Nº DA ASSOCIADA": "MEMBER NUMBER",
  "Desde ": "Since ",
  "  ·  Válida até ": "  ·  Valid until ",
  "Carteirinha baixada! 🪪": "Membership card downloaded! 🪪",
  "ASF — ASSOCIAÇÃO SURF FEMININO": "ASF — WOMEN’S SURF ASSOCIATION",
  "ASF — Associação de Surf Feminino": "ASF — Women’s Surf Association"
};
  const get = (table, key) => Object.hasOwn(table, key) ? table[key] : key;
  const t = (key) => english && Object.hasOwn(messages, key) ? messages[key] : (english ? get(ui, key) : key);
  const level = (key) => english ? get(ui, key) : key;
  window.ASF_CARD_LANGUAGE = Object.freeze({
    english, t, level,
    drawPage() {
      const switcher = document.getElementById('asf-card-language');
      switcher.setAttribute('aria-label', english ? 'Language' : 'Idioma');
      switcher.querySelector(english ? '[lang=en]' : '[lang="pt-BR"]').setAttribute('aria-current', 'true');
      if (!english) return;
      document.title = get(ui, document.title);
      const description = document.querySelector('meta[name="description"]');
      if (description) description.content = get(ui, description.content);
      // Translate only the initial static HTML, before auth or storage restore any user data.
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node; (node = walker.nextNode());) {
        if (node.parentElement.closest('script, style, noscript, [data-asf-card-language]')) continue;
        const original = node.nodeValue.trim();
        if (original) node.nodeValue = node.nodeValue.replace(original, get(ui, original));
      }
      for (const element of document.querySelectorAll('[alt], [placeholder], [aria-label]')) {
        for (const attr of ['alt', 'placeholder', 'aria-label']) {
          if (element.hasAttribute(attr)) element.setAttribute(attr, get(ui, element.getAttribute(attr)));
        }
      }
      for (const link of document.querySelectorAll('a[data-card-en-href]')) link.setAttribute('href', link.dataset.cardEnHref);
    }
  });
})();
