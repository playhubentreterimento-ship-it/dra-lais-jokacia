import { isPreLancamento } from './config';

export interface TimelineItem {
  id: string;
  label: string;
  title: string;
  description: string;
  icon: 'heart-handshake' | 'stethoscope' | 'graduation-cap' | 'baby' | 'compass';
}

export interface ServiceCardItem {
  id: string;
  number: string;
  tag: string;
  title: string;
  quote: string;
  description: string;
  highlights: string[];
  visualType: 'nutrition' | 'hormonal' | 'biomarkers' | 'parchment';
  image?: string;
  imageSecondary?: string;
  whatsappTopic: string;
}

export interface ProcessStepItem {
  number: string;
  title: string;
  subtitle: string;
  description: string;
}

export interface ConsultModeTab {
  id: 'online' | 'presencial';
  label: string;
  eyebrow: string;
  title: string;
  description: string;
  whenMakesSense: string[];
  complementNote: string;
  followUpNote: string;
}

export interface FeedPostItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  image: string;
  alt: string;
}

export interface FaqItem {
  question: string;
  answerPre: string;
  answerActive: string;
}

export const CONTENT = {
  brand: {
    name: 'Dra. Laís Jokácia',
    role: 'Médica | Clínica Geral',
    city: 'Dourados-MS',
    eyebrowHero: 'DRA. LAÍS JOKÁCIA · MÉDICA CLÍNICA GERAL · DOURADOS-MS',
  },

  nav: {
    links: [
      { label: 'Sobre', href: '#sobre' },
      { label: 'Atendimento', href: '#atendimento' },
      { label: 'Como funciona', href: '#como-funciona' },
      { label: 'Conteúdo', href: '#conteudo' },
      { label: 'FAQ', href: '#faq' },
    ],
  },

  hero: {
    headlineBefore: 'Uma médica que',
    headlineScript: 'escuta,',
    headlineAfter: 'investiga a causa e acompanha de perto.',
    subheadline:
      'Consultas online e presenciais, com um olhar individual para cada história. Porque cada caso é um caso.',
    secondaryCta: 'Conhecer a Dra. Laís',
    floatingCardTitle: 'Online e presencial · Dourados-MS',
    floatingCardSubtitle: 'Formato definido caso a caso, conforme sua necessidade clínica.',
    scrollHint: 'Role para conhecer',
  },

  marquee: [
    'Emagrecimento com saúde',
    'Saúde hormonal',
    'Menopausa',
    'Check-up',
    'Exames',
    'Suplementação',
    'Medicamentos',
  ],

  about: {
    eyebrow: 'TRAJETÓRIA & PROPÓSITO',
    titleBefore: 'Prazer, eu sou',
    titleScript: 'Laís.',
    badgeNumeric: '2 formações · 1 propósito',
    lead: 'Formada em Enfermagem e depois em Medicina. Duas formações, um só propósito: cuidar de pessoas.',
    philosophy: 'Acredito na medicina que escuta, acolhe e trata com ciência e humanidade.',
    narrative:
      'Antes da prescrição, existe uma história de rotina, sono, alimentação, sintomas e emoções que precisam ser compreendidos sem pressa. Minha prática une o olhar humano construído desde a Enfermagem ao raciocínio clínico da Medicina.',
    timeline: [
      {
        id: 'enfermagem',
        label: 'A base do acolhimento',
        title: 'Graduação em Enfermagem',
        description:
          'Onde nasceu a escuta atenta à beira do cuidado diário e a certeza de que técnica e presença caminham juntas.',
        icon: 'heart-handshake',
      },
      {
        id: 'medicina',
        label: 'Investigação clínica',
        title: 'Graduação em Medicina',
        description:
          'Aprofundamento diagnóstico para investigar causas com rigor científico, clareza e responsabilidade ética.',
        icon: 'stethoscope',
      },
      {
        id: 'pos-graduacao',
        label: 'Atualização contínua',
        title: 'Pós-graduação em Endocrinologia em andamento',
        description:
          'Estudo contínuo voltado ao metabolismo, saúde hormonal, menopausa e qualidade de vida na prática clínica.',
        icon: 'graduation-cap',
      },
      {
        id: 'maternidade',
        label: 'Vida real',
        title: 'Mãe do João Pedro',
        description:
          'Meu maior incentivo diário — e a vivência real do quanto rotina familiar, energia e saúde precisam conversar.',
        icon: 'baby',
      },
      {
        id: 'essencia',
        label: 'Fora do consultório',
        title: 'Viagens, corrida, cães e cavalos',
        description:
          'Paixões que renovam minha energia e lembram que saúde faz sentido quando sustenta uma vida com movimento e conexão.',
        icon: 'compass',
      },
    ] as TimelineItem[],
  },

  services: {
    eyebrow: 'FRENTES DE CUIDADO',
    titleBefore: 'Quatro frentes, um cuidado',
    titleScript: 'individual',
    subtitle:
      'Sem protocolos prontos. Cada conduta nasce da escuta da sua rotina, da história clínica e do que faz sentido para o seu momento.',
    items: [
      {
        id: 'emagrecimento',
        number: '01',
        tag: 'Metabolismo & Hábitos',
        title: 'Emagrecimento com saúde',
        quote: '“Comer bem não é comer pouco.”',
        description:
          'Investigação clínica de metabolismo, rotina alimentar, sono, saciedade e fatores que dificultam a constância, sem dietas extremas.',
        highlights: [
          'Avaliação de sono, saciedade e rotina real',
          'Estratégia sustentável e acompanhamento próximo',
          'Olhar clínico para exames e composição de hábitos',
        ],
        visualType: 'nutrition',
        image: '/assets/feed-01.png',
        imageSecondary: '/assets/feed-03.png',
        whatsappTopic: 'Emagrecimento com saúde',
      },
      {
        id: 'hormonal',
        number: '02',
        tag: 'Equilíbrio & Maturidade',
        title: 'Saúde hormonal e menopausa',
        quote: '“Equilíbrio clínico para atravessar cada fase com qualidade de vida.”',
        description:
          'Acolhimento de queixas como oscilações de energia, calorões, alterações de sono, humor e disposição feminina e masculina.',
        highlights: [
          'Escuta cuidadosa dos sintomas do dia a dia',
          'Avaliação criteriosa na transição da menopausa',
          'Conduta individualizada com base clínica e segurança',
        ],
        visualType: 'hormonal',
        whatsappTopic: 'Saúde hormonal e menopausa',
      },
      {
        id: 'checkup',
        number: '03',
        tag: 'Investigação Clínica',
        title: 'Check-up e interpretação de exames',
        quote: '“Exames contam uma história quando lidos junto com o que você sente.”',
        description:
          'Leitura integrada de exames laboratoriais correlacionada aos seus sintomas — cansaço persistente, queda de cabelo, indisposição e prevenção.',
        highlights: [
          'Solicitação racional de exames conforme a anamnese',
          'Correlação entre clínica, sintomas e marcadores',
          'Explicação clara para que você entenda cada etapa',
        ],
        visualType: 'biomarkers',
        whatsappTopic: 'Check-up e interpretação de exames',
      },
      {
        id: 'medicamentos',
        number: '04',
        tag: 'Uso Consciente',
        title: 'Revisão de medicamentos e suplementação',
        quote: '“Suplementar com critério começa por revisar o que já faz parte da sua rotina.”',
        description:
          'Análise de medicamentos de uso contínuo que podem impactar nutrientes, organização de horários e indicação responsável quando há necessidade.',
        highlights: [
          'Avaliação de interações e depleção de nutrientes',
          'Organização prática de horários na rotina',
          'Suplementação apenas quando clinicamente indicada',
        ],
        visualType: 'parchment',
        image: '/assets/feed-05.png',
        whatsappTopic: 'Revisão de medicamentos e suplementação',
      },
    ] as ServiceCardItem[],
  },

  howItWorks: {
    eyebrow: 'JORNADA DE CUIDADO',
    titleBefore: 'Do primeiro contato ao',
    titleScript: 'acompanhamento',
    subtitle: () =>
      isPreLancamento()
        ? 'Conheça como funcionará cada etapa do atendimento assim que a agenda de consultas for aberta.'
        : 'Um processo pensado para que você se sinta acolhida, compreendida e orientada com clareza em cada passo.',
    steps: [
      {
        number: '01',
        title: 'Conversa inicial pelo WhatsApp',
        subtitle: 'Primeiro acolhimento',
        description:
          'Você entra em contato pelo WhatsApp, compartilha brevemente o que busca cuidar e recebe orientação sobre o formato mais adequado para o seu caso.',
      },
      {
        number: '02',
        title: 'Consulta online ou presencial, com escuta detalhada',
        subtitle: 'Tempo para a sua história',
        description:
          'Uma anamnese completa sobre sintomas, histórico de saúde, sono, alimentação, rotina, exames anteriores e medicamentos em uso — sem pressa.',
      },
      {
        number: '03',
        title: 'Plano de cuidado individual, com exames quando necessários',
        subtitle: 'Conduta sob medida',
        description:
          'Definição conjunta dos próximos passos: ajustes possíveis na rotina, solicitação criteriosa de exames quando indicados e orientações claras.',
      },
      {
        number: '04',
        title: 'Retorno e acompanhamento',
        subtitle: 'Continuidade real',
        description:
          'Reavaliação dos exames e da adaptação ao plano de cuidado, ajustando o caminho com proximidade conforme a evolução clínica.',
      },
    ] as ProcessStepItem[],
  },

  onlineConsult: {
    eyebrow: 'MODELO HÍBRIDO · CASO A CASO',
    titleBefore: 'Será que a consulta online',
    titleScript: 'funciona?',
    intro:
      'Grande parte da investigação em Clínica Geral nasce de uma anamnese bem feita: ouvir com atenção a cronologia dos sintomas, revisar exames e compreender sua rotina. O formato ideal — online ou presencial — é avaliado pela Dra. Laís, caso a caso.',
    tabs: [
      {
        id: 'online',
        label: 'Consulta Online',
        eyebrow: 'TELEMEDICINA COM TEMPO E PRESENÇA',
        title: 'A mesma escuta detalhada, onde você estiver.',
        description:
          'Por videochamada, com tempo reservado para conversar com calma sobre seus sintomas, histórico, rotina, alimentação, sono e medicamentos. Quando necessário, solicitações de exames e documentos médicos digitais são emitidos conforme as normas vigentes.',
        whenMakesSense: [
          'Investigação inicial de sintomas, cansaço, rotina metabólica e menopausa',
          'Solicitação e interpretação detalhada de exames laboratoriais e check-up',
          'Revisão de medicamentos em uso e organização de suplementação',
          'Pacientes fora de Dourados-MS ou com rotina que pede praticidade sem perder profundidade',
        ],
        complementNote:
          'Se durante a avaliação surgir qualquer sinal que exija exame físico presencial, a Dra. Laís orienta com transparência o encaminhamento ou atendimento presencial.',
        followUpNote:
          'No atendimento online, a necessidade e o prazo de retorno são definidos conforme avaliação individual da médica.',
      },
      {
        id: 'presencial',
        label: 'Consulta Presencial',
        eyebrow: 'PRESENÇA EM DOURADOS-MS',
        title: 'Olho no olho e exame físico quando indicado.',
        description:
          'Realizada em Dourados-MS, une a anamnese aprofundada à avaliação física presencial quando o quadro clínico pede esse contato direto no consultório.',
        whenMakesSense: [
          'Quadros que exigem exame físico direcionado durante a consulta',
          'Pacientes de Dourados-MS e região que preferem o encontro presencial',
          'Continuidade presencial indicada após triagem ou conversa prévia',
          'Avaliações clínicas globais com acompanhamento próximo na cidade',
        ],
        complementNote:
          'Online e presencial não competem: conversam entre si para oferecer segurança clínica e comodidade conforme cada momento do seu acompanhamento.',
        followUpNote:
          'No atendimento presencial, há retorno em até 15 dias quando necessário para reavaliação da consulta.',
      },
    ] as ConsultModeTab[],
    followUpBox: {
      title: 'Política clara de acompanhamento',
      presencialLabel: 'Presencial (Dourados-MS)',
      presencialText: 'Retorno em até 15 dias para reavaliação vinculada à consulta.',
      onlineLabel: 'Consulta Online',
      onlineText: 'Retorno definido conforme avaliação clínica individual da Dra. Laís.',
      hybridNote: 'O formato de atendimento é sempre alinhado caso a caso pela médica.',
    },
  },

  educationalContent: {
    eyebrow: 'CONTEÚDO EDUCATIVO',
    titleBefore: 'Informação que',
    titleScript: 'cuida',
    subtitle:
      'Saúde explicada com clareza para escolhas mais conscientes no seu dia a dia. Arraste para explorar os temas.',
    instagramCta: 'Ver mais no Instagram @laisjokacia',
    disclaimer: 'Conteúdo educativo, não substitui consulta médica.',
    posts: [
      {
        id: 'feed-01',
        title: 'Mais frutas e verduras',
        subtitle: 'Fibras, nutrientes e saciedade: comer bem não é comer pouco.',
        category: 'Alimentação & Saciedade',
        image: '/assets/feed-01.png',
        alt: 'Arte educativa da Dra. Laís Jokácia sobre mais frutas e verduras: fibras, nutrientes e saciedade.',
      },
      {
        id: 'feed-02',
        title: 'Dormir bem não é luxo',
        subtitle: 'Sono ruim bagunça energia, fome e constância ao longo do dia.',
        category: 'Sono & Rotina',
        image: '/assets/feed-02.png',
        alt: 'Arte educativa da Dra. Laís Jokácia sobre a importância do sono na energia e regulação da fome.',
      },
      {
        id: 'feed-03',
        title: 'Refeição organizada',
        subtitle: 'Quando a semana já está pensada, a escolha diária fica mais leve.',
        category: 'Organização Prática',
        image: '/assets/feed-03.png',
        alt: 'Arte educativa da Dra. Laís Jokácia sobre refeição organizada para evitar beliscos por impulso.',
      },
      {
        id: 'feed-04',
        title: 'Água todos os dias',
        subtitle: 'Hidratação constante também participa da energia e da disposição.',
        category: 'Hábitos Base',
        image: '/assets/feed-04.png',
        alt: 'Arte educativa da Dra. Laís Jokácia sobre hidratação diária, energia e disposição.',
      },
      {
        id: 'feed-05',
        title: 'Medicamentos que roubam nutrientes',
        subtitle: 'O uso contínuo merece revisão atenta para prevenir deficiências.',
        category: 'Uso Consciente',
        image: '/assets/feed-05.png',
        alt: 'Arte educativa da Dra. Laís Jokácia sobre medicamentos de uso contínuo que podem reduzir nutrientes.',
      },
      {
        id: 'feed-06',
        title: 'Exames de sangue e queda de cabelo',
        subtitle: 'Investigar marcadores laboratoriais ajuda a entender a causa real.',
        category: 'Exames & Clínica',
        image: '/assets/feed-06.png',
        alt: 'Arte educativa da Dra. Laís Jokácia sobre exames de sangue investigados em quadros de queda de cabelo.',
      },
    ] as FeedPostItem[],
  },

  recognize: {
    eyebrow: 'VOCÊ SE RECONHECE?',
    phrases: [
      '“Já tentei de tudo e não consigo emagrecer.”',
      '“Os exames dizem que está tudo bem, mas eu não me sinto bem.”',
      '“Vivo cansada e já não sei o que é normal.”',
      '“Quero ser ouvida de verdade.”',
    ],
    closingTitle: 'Cada história merece ser investigada.',
    closingSubtitle:
      'Sintomas não aparecem isolados. Compreender o contexto por trás do que você sente é o primeiro passo de um cuidado sério.',
  },

  faq: {
    eyebrow: 'DÚVIDAS FREQUENTES',
    titleBefore: 'Perguntas',
    titleScript: 'essenciais',
    subtitle: 'Respostas diretas para que você saiba exatamente como funciona o atendimento.',
    items: [
      {
        question: 'Como funciona a consulta online?',
        answerPre:
          'A consulta online será realizada por videochamada individual, com tempo dedicado para ouvir sua história clínica, rotina, sintomas, exames prévios e medicamentos em uso. Quando clinicamente indicado, poderão ser emitidos pedidos de exames e prescrições com assinatura digital.',
        answerActive:
          'É realizada por videochamada individual, com tempo dedicado para ouvir sua história clínica, rotina, sintomas, exames prévios e medicamentos em uso. Quando clinicamente indicado, são emitidos pedidos de exames e documentos médicos digitais.',
      },
      {
        question: 'Preciso ir presencialmente?',
        answerPre:
          'Nem sempre. Muitas avaliações clínicas iniciais, revisões de exames e acompanhamentos podem acontecer online com segurança. O formato — online ou presencial em Dourados-MS — será definido caso a caso pela Dra. Laís, conforme sua necessidade clínica.',
        answerActive:
          'Nem sempre. Muitas avaliações clínicas iniciais, revisões de exames e acompanhamentos acontecem online com segurança. Caso o quadro exija exame físico, a Dra. Laís indica o atendimento presencial em Dourados-MS.',
      },
      {
        question: 'Como agendo?',
        answerPre:
          'Neste momento o registro CRM-MS encontra-se em emissão, por isso os agendamentos ainda não foram iniciados. Você já pode entrar na lista de espera pelo WhatsApp para ser avisada em primeira mão assim que a agenda abrir.',
        answerActive:
          'Todo o primeiro contato acontece diretamente pelo WhatsApp. Ao clicar nos botões desta página, você inicia uma conversa para alinhar sua necessidade, verificar disponibilidade e definir o formato da consulta.',
      },
      {
        question: 'Há retorno?',
        answerPre:
          'Quando os atendimentos iniciarem, as consultas presenciais contarão com retorno em até 15 dias quando necessário para reavaliação. Nas consultas online, o retorno será definido conforme avaliação clínica individual da Dra. Laís.',
        answerActive:
          'Nas consultas presenciais, há retorno em até 15 dias quando necessário para reavaliação vinculada ao atendimento. Nas consultas online, o retorno é definido conforme avaliação clínica individual da Dra. Laís.',
      },
      {
        question: 'Que tipo de caso a Dra. Laís atende?',
        answerPre:
          'Como Médica Clínica Geral, com pós-graduação em Endocrinologia em andamento, suas principais frentes de cuidado incluem emagrecimento com saúde, saúde hormonal e menopausa, check-up e interpretação de exames, além de revisão de medicamentos e suplementação.',
        answerActive:
          'Como Médica Clínica Geral, com pós-graduação em Endocrinologia em andamento, atende adultos buscando emagrecimento com saúde, cuidado na menopausa e saúde hormonal, check-up clínico, interpretação de exames e revisão de medicamentos e suplementação.',
      },
      {
        question: 'Como cada caso é avaliado?',
        answerPre:
          'De forma individualizada, sem protocolos padronizados. A avaliação considera anamnese detalhada, histórico pessoal e familiar, qualidade do sono, alimentação, rotina real e exames complementares solicitados apenas quando necessários.',
        answerActive:
          'De forma individualizada, sem protocolos padronizados. A avaliação considera anamnese detalhada, histórico pessoal e familiar, qualidade do sono, alimentação, rotina real e exames complementares solicitados apenas quando necessários.',
      },
    ] as FaqItem[],
  },

  finalCta: {
    eyebrowPre: 'LISTA DE ESPERA EXCLUSIVA',
    eyebrowActive: 'ATENDIMENTO INDIVIDUALIZADO',
    headlineBefore: 'Sua história merece ser',
    headlineScript: 'ouvida.',
    subtextPre:
      'Deixe seu contato na lista de espera ou fale pelo WhatsApp para ser avisada assim que a agenda de consultas em Dourados-MS e online for aberta.',
    subtextActive:
      'Converse pelo WhatsApp para alinhar seu momento e verificar o formato mais adequado para a sua consulta.',
    locationNote: 'Atendimento online e presencial em Dourados-MS.',
    formTitlePre: 'Receber aviso de abertura da agenda',
    formTitleActive: 'Iniciar conversa com mensagem personalizada',
    formFields: {
      nameLabel: 'Seu nome',
      namePlaceholder: 'Como prefere ser chamada(o)?',
      phoneLabel: 'Seu WhatsApp',
      phonePlaceholder: '(67) 99999-9999',
      goalLabel: 'O que você busca cuidar?',
      goalPlaceholder: 'Ex.: check-up, cansaço, menopausa, emagrecimento com saúde...',
    },
  },

  footer: {
    disclaimer: 'Este site tem caráter informativo e não substitui consulta médica.',
    rights: 'Todos os direitos reservados.',
  },
};
