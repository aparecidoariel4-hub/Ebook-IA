import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { getFirestore, collection, addDoc, doc, getDoc, getDocs, query, updateDoc } from 'firebase/firestore';
import { 
  ChevronRight, Download, BookOpen, Facebook, Monitor, 
  CheckCircle, Sparkles, Wand2, ArrowLeft, Users, 
  LayoutTemplate, FileText, Play, Star, Shield, 
  ArrowRight, X, Eye, Target, TrendingUp, ExternalLink,
  Link as LinkIcon, DownloadCloud, CreditCard, 
  Settings, Activity, BarChart3, PlusCircle, 
  Home, Edit3, RefreshCw, Code, Globe, Copy,
  History, Globe2, Plus, PenTool, ImageIcon, Layers,
  Smartphone, Check, Share2, Zap
} from 'lucide-react';

const apiKey = ""; 

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const fetchWithRetry = async (url, options, retries = 3) => {
  const delays = [1000, 2500, 5000];
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, options);
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      return await response.json();
    } catch (error) {
      if (i === retries - 1) throw error;
      await sleep(delays[i]);
    }
  }
};

const generateTextAI = async (prompt, systemInstruction) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
  const payload = { contents: [{ parts: [{ text: prompt }] }], systemInstruction: { parts: [{ text: systemInstruction }] }, generationConfig: { temperature: 0.7 } };
  try {
    const data = await fetchWithRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "Erro ao gerar conteúdo.";
  } catch (error) { return null; }
};

const generateImageAI = async (prompt) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-generate-001:predict?key=${apiKey}`;
  const payload = { instances: { prompt: prompt }, parameters: { sampleCount: 1 } };
  try {
    const data = await fetchWithRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    return `data:image/png;base64,${data.predictions[0].bytesBase64Encoded}`;
  } catch (error) { return null; }
};

const NICHES = {
  "Beleza & Estética": ["Remoção de Manchas e Espinhas", "Skincare Orgânico", "Rejuvenescimento Natural"],
  "Saúde & Fitness": ["Secando em 30 Dias", "Hipertrofia Feminina", "Detox Profundo"],
  "Relacionamento": ["Como Salvar o Casamento", "Conquista de Alto Valor", "Recuperação Pós-Término"],
  "Finanças & Negócios": ["Como Sair das Dívidas", "Viver de Internet", "Renda Extra em Casa"],
  "Marketing Digital": ["Vendas no Instagram", "Tráfego Pago (Ads)", "Copywriting Milionário"]
};

const PREMIUM_THUMBNAILS = [
  "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1499750310107-5fef28a66643?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=800&auto=format&fit=crop"
];

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [toast, setToast] = useState(null);

  // Estados Firebase
  const [firebaseDb, setFirebaseDb] = useState(null);
  const [fbUser, setFbUser] = useState(null);
  const [livePageData, setLivePageData] = useState(null);
  const [userHistory, setUserHistory] = useState([]);
  const [publishedUrl, setPublishedUrl] = useState('');

  // Estados Criação
  const [step, setStep] = useState(0); 
  const [formData, setFormData] = useState({ 
    niche: '', subNiche: '', format: 'Ebook', audience: '', price: '', checkoutLink: '', currency: 'R$', chaptersCount: 'auto' 
  });
  const [customInput, setCustomInput] = useState('');
  
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState("");
  const [generatedProduct, setGeneratedProduct] = useState(null);
  
  // Modais
  const [viewingSalesPage, setViewingSalesPage] = useState(false);
  const [readingEbook, setReadingEbook] = useState(false);
  const [editSitePrompt, setEditSitePrompt] = useState('');
  const [isEditingSite, setIsEditingSite] = useState(false);
  const [editStatus, setEditStatus] = useState("");

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    let isMounted = true;
    document.body.style.backgroundColor = '#050505'; 
    document.body.style.color = '#ffffff';
    document.body.style.fontFamily = "'Inter', system-ui, sans-serif";
    document.body.style.margin = "0";

    const initFirebase = async () => {
      try {
        if (typeof __firebase_config === 'undefined') return;
        const firebaseConfig = JSON.parse(__firebase_config);
        const app = initializeApp(firebaseConfig);
        const auth = getAuth(app);
        const db = getFirestore(app);
        if (isMounted) setFirebaseDb(db);

        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }

        onAuthStateChanged(auth, (u) => {
          if (isMounted && u) { setFbUser(u); fetchHistory(db, u.uid); }
        });

        const urlParams = new URLSearchParams(window.location.search);
        const pageId = urlParams.get('p');
        if (pageId && db) {
          const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
          const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'published_sites', pageId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists() && isMounted) setLivePageData(docSnap.data());
        }
      } catch (e) { console.error("Firebase init erro", e); }
    };
    initFirebase();
    return () => { isMounted = false; };
  }, []);

  const fetchHistory = async (db, uid) => {
    try {
      const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
      const historyRef = collection(db, 'artifacts', appId, 'users', uid, 'products');
      const q = query(historyRef);
      const querySnapshot = await getDocs(q);
      const items = [];
      querySnapshot.forEach((doc) => { items.push({ id: doc.id, ...doc.data() }); });
      
      items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setUserHistory(items);
    } catch (error) { console.log("Sem histórico"); }
  };

  const handleNext = () => setStep(prev => prev + 1);
  const handleBack = () => setStep(prev => Math.max(0, prev - 1));

  const startCreation = () => {
    setStep(1); setActiveTab('create'); setGeneratedProduct(null); setPublishedUrl('');
    setFormData({ niche: '', subNiche: '', format: 'Ebook', audience: '', price: '', checkoutLink: '', currency: 'R$', chaptersCount: 'auto' });
    setCustomInput('');
  };

  const handleCustomInputSubmit = () => {
    if(!customInput.trim()) return;
    if(step === 1) { setFormData({...formData, niche: customInput, subNiche: ''}); setCustomInput(''); handleNext(); }
    else if(step === 2) { setFormData({...formData, subNiche: customInput}); setCustomInput(''); handleNext(); }
  };

  const updateCheckoutLink = async (newLink) => {
    const updatedData = { ...formData, checkoutLink: newLink };
    setFormData(updatedData);
    if (generatedProduct) {
      const updatedProduct = { ...generatedProduct, formData: updatedData };
      setGeneratedProduct(updatedProduct);
      
      if (firebaseDb && fbUser && generatedProduct.id) {
         try {
           const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
           const docRef = doc(firebaseDb, 'artifacts', appId, 'users', fbUser.uid, 'products', generatedProduct.id);
           await updateDoc(docRef, updatedProduct);
         } catch(e) { console.log("Erro ao atualizar link no banco", e); }
      }
    }
  };

  const fetchSuggestedPrice = async () => {
    setIsLoading(true); setLoadingMsg("Calculando preço estratégico...");
    const prompt = `Sugira APENAS um preço final em Reais (R$) para um E-book premium ultra secreto sobre "${formData.subNiche}". Responda SÓ o número com vírgula (ex: 97,90). Não explique nada.`;
    const suggested = await generateTextAI(prompt, "Estrategista financeiro de alta conversão.");
    setFormData(prev => ({ ...prev, price: suggested ? suggested.replace(/[^0-9,]/g, '') : '67,90' }));
    setIsLoading(false); handleNext();
  };

  const generateFullProduct = async () => {
    setIsLoading(true);
    try {
      setLoadingMsg(`Invocando o Copywriter Supremo e Mestre de Receitas...`);
      
      // IA MESTRE - COM TRAVA DE RECEITAS CASEIRAS (REGRA 5)
      const ebookSystem = `Você é um ESPECIALISTA ABSOLUTO e o maior MENTOR do mundo no seu nicho.
      REGRAS INQUEBRÁVEIS DO E-BOOK:
      1. NUNCA minta sobre ciência, mas VENDA O SEGREDO. O tom do e-book deve ser como se você estivesse revelando algo restrito que a indústria tenta esconder.
      2. NUNCA RESUMA. Seja incrivelmente detalhista, exaustivo e didático.
      3. FORMATO CRÍTICO: Use formatação Markdown (# para Título, ## para Capítulos, ### para Subtópicos).
      4. IMAGENS OBRIGATÓRIAS: Insira EXATAMENTE as tags [IMAGEM_1] e [IMAGEM_2] espalhadas de forma natural dentro dos capítulos para ilustrar o processo. NUNCA mude o nome dessas tags.
      5. RECEITAS CASEIRAS E DICAS (CRÍTICO): Se o nicho ou tema for minimamente relacionado a "Beleza", "Estética", "Saúde" ou "Emagrecimento", você DEVE obrigatoriamente incluir capítulos ou seções com "Receitas Caseiras" reais, baratas e validadas, com o passo a passo prático para a pessoa fazer em casa. Isso é obrigatório!`;
      
      let chaptersInstruction = formData.chaptersCount === 'auto' 
        ? "Crie a quantidade de capítulos necessária para ser a maior enciclopédia desse nicho."
        : `Crie EXATAMENTE ${formData.chaptersCount} capítulos profundos.`;

      const ebookPrompt = `Escreva o Livro Digital DEFINITIVO sobre: "${formData.subNiche}". 
      Público e suas Dores: ${formData.audience}. 
      ${chaptersInstruction}
      Relembrando: Seja agressivo na persuasão, entregue técnicas infalíveis, receitas reais (se for beleza/saúde) e use as tags [IMAGEM_1] e [IMAGEM_2] em parágrafos separados.`;

      const ebookContent = await generateTextAI(ebookPrompt, ebookSystem) || "# Erro ao gerar Ebook.";

      setLoadingMsg("Redigindo Site de Vendas (Copy Black Hat)...");
      const salesPrompt = `Crie a Copy de uma Landing Page de Alta Conversão para o E-book: "${formData.subNiche}". Preço: R$ ${formData.price}.
      
      O TOM DEVE SER AGRESSIVO E CURIOSO. 
      Exemplo de Headline BOA: "Descobri uma forma muito secreta para tirar espinhas e manchas da pele..." ou "O método que a indústria não quer que você saiba para..."
      
      RETORNE APENAS O JSON PURO E EXATO, sem marcações markdown de bloco de código (\`\`\`json):
      {
        "headline": "Sua headline hiper chamativa e curiosa aqui",
        "subheadline": "Como esse método simples transforma sua realidade de verdade. Clique abaixo para adquirir.",
        "modules": [
          {"chapter": "MÓDULO 01", "title": "A Revelação do Método", "desc": "Descricao persuasiva..."},
          {"chapter": "MÓDULO 02", "title": "O Segredo na Prática", "desc": "Descricao persuasiva..."},
          {"chapter": "MÓDULO 03", "title": "Acelerando os Resultados", "desc": "Descricao persuasiva..."}
        ],
        "guarantee": "Sua garantia incondicional de 7 dias ou seu dinheiro de volta."
      }`;
      const salesText = await generateTextAI(salesPrompt, "Retorne EXATAMENTE um JSON válido e puro.");
      let salesData = { headline: `O Método Secreto sobre ${formData.subNiche}`, subheadline: "O passo a passo revelado. Clique no botão abaixo para adquirir.", modules: [{chapter: "MÓDULO 1", title: "O Início", desc: "A base."}], guarantee: "Garantia de 7 dias." };
      try { const jsonMatch = salesText.match(/\{[\s\S]*\}/); if (jsonMatch) salesData = JSON.parse(jsonMatch[0]); } catch(e) {}

      setLoadingMsg("Gerando Artes Nível Premium (Bloqueando Imagens Incorretas)...");
      
      // TRAVA DE ANIMAIS (NO DOGS) - Só gera imagens perfeitas e ligadas ao tema
      const coverPrompt = `A hyper-realistic, highly professional premium ebook cover design. Theme explicitly strictly about: "${formData.subNiche}". Cinematic studio lighting, sleek and luxury aesthetic, 8k resolution. NO random animals. DO NOT show dogs unless the topic explicitly says dogs.`;
      const coverImage = await generateImageAI(coverPrompt) || PREMIUM_THUMBNAILS[0];

      setLoadingMsg("Gerando O Criativo de Fundo / Ads Perfeito...");
      const adPrompt = `A hyper-realistic background photography for a Facebook Ad. Niche: "${formData.niche}". Specific topic: "${formData.subNiche}". 
      CRITICAL RULE: Show the human result or the premium environment of this specific niche. 
      If it is about skin/beauty, show a flawless face applying a treatment. 
      If it is about money, show a premium lifestyle. 
      DO NOT SHOW DOGS OR ANIMALS UNLESS THE NICHE IS ABOUT PETS. NO TEXT. Cinematic dark mood lighting, highly emotional, 8k resolution.`;
      const adImage = await generateImageAI(adPrompt) || PREMIUM_THUMBNAILS[1];

      setLoadingMsg("Gerando Imagens Internas Passo a Passo...");
      const internalImage1 = await generateImageAI(`A highly professional, macro close-up photography demonstrating a practical tool, ingredient, step, or process strictly used in the topic: "${formData.subNiche}". Educational, premium magazine style, 8k. NO TEXT. NO ANIMALS.`) || PREMIUM_THUMBNAILS[2];
      const internalImage2 = await generateImageAI(`A beautiful lifestyle photography showing a happy person achieving the ultimate successful result and transformation after mastering "${formData.subNiche}". Bright, premium lighting, 8k. NO TEXT. NO ANIMALS.`) || PREMIUM_THUMBNAILS[3];

      const finalProduct = { content: ebookContent, salesCopy: salesData, coverUrl: coverImage, adUrl: adImage, internalImg1: internalImage1, internalImg2: internalImage2, formData: formData };
      setGeneratedProduct(finalProduct);
      
      if (firebaseDb && fbUser) {
        try {
          const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
          const docRef = await addDoc(collection(firebaseDb, 'artifacts', appId, 'users', fbUser.uid, 'products'), { ...finalProduct, createdAt: new Date().toISOString() });
          setGeneratedProduct({ ...finalProduct, id: docRef.id }); 
          fetchHistory(firebaseDb, fbUser.uid); 
        } catch(e) {}
      }

      setIsLoading(false);
      setStep(8);
      setActiveTab('dashboard');
    } catch (error) {
      console.error(error);
      setIsLoading(false);
      showToast("Houve uma instabilidade de conexão. Por favor, tente novamente.", "error");
    }
  };

  const translateProduct = async (targetLang, targetCurrency, priceMultiplier) => {
    setIsLoading(true); setLoadingMsg(`Traduzindo estrutura para ${targetLang}...`);
    try {
      const transSystem = "Tradutor Nativo de Elite. Retorne EXATAMENTE o JSON puro.";
      const transPromptCopy = `Traduza os valores textuais deste JSON para ${targetLang}. JSON Original:\n${JSON.stringify(generatedProduct.salesCopy)}`;
      const translatedSalesText = await generateTextAI(transPromptCopy, transSystem);
      let newSalesData = generatedProduct.salesCopy;
      try { const jsonMatch = translatedSalesText.match(/\{[\s\S]*\}/); if (jsonMatch) newSalesData = JSON.parse(jsonMatch[0]); } catch(e) {}

      const transPromptEbook = `Traduza o livro digital abaixo para ${targetLang}.
      REGRAS CRÍTICAS DE SISTEMA:
      1. NÃO TRADUZA, NÃO TOQUE E NÃO ALTERE AS TAGS: [IMAGEM_1] e [IMAGEM_2]. Elas devem ficar exatamente assim, em português.
      2. Mantenha TODA a formatação Markdown intacta (#, ##).
      TEXTO:\n\n${generatedProduct.content}`;
      
      const newEbookContent = await generateTextAI(transPromptEbook, "Tradutor que respeita tags de sistema.");

      const currentPriceNum = parseFloat(formData.price.replace(',', '.'));
      const newPrice = (currentPriceNum * priceMultiplier).toFixed(2).replace('.', ',');
      const newFormData = { ...formData, price: newPrice, currency: targetCurrency };
      setFormData(newFormData);
      
      const newProduct = { ...generatedProduct, content: newEbookContent, salesCopy: newSalesData, formData: newFormData };
      setGeneratedProduct(newProduct);
      showToast(`Produto traduzido para ${targetLang} com sucesso!`, "success");
    } catch (e) { showToast("Erro na tradução.", "error"); } finally { setIsLoading(false); }
  };

  const handleEditSalesPage = async () => {
    if (!editSitePrompt.trim()) return;
    setIsEditingSite(true);
    setEditStatus("Analisando pedido de alteração...");
    
    // Agora o Mestre atua como Designer e Copywriter, trocando fotos SE pedido.
    const editInstruction = `Você é um Web Designer e Copywriter de Elite.
    O usuário pediu para atualizar o site de vendas (Landing Page).
    JSON ATUAL:\n${JSON.stringify(generatedProduct.salesCopy)}\n
    PEDIDO DO USUÁRIO:\n"${editSitePrompt}"\n
    
    REGRAS:
    1. Se o usuário pediu para alterar textos, mude os valores no JSON.
    2. Se o usuário pediu para MUDAR A FOTO DE FUNDO/CRIATIVO (ex: "coloque uma foto de clínica de beleza", "foto de mansão"), preencha o campo "newBackgroundPrompt" com um prompt detalhado em INGLÊS para a IA gerar a imagem. Se não pediu, deixe "newBackgroundPrompt": null.
    
    RETORNE APENAS O JSON PURO E EXATO, sem marcações (sem \`\`\`json):
    {
      "headline": "...",
      "subheadline": "...",
      "modules": [...],
      "guarantee": "...",
      "newBackgroundPrompt": null
    }`;
    
    try {
      setEditStatus("Reescrevendo a Copy da Página...");
      const newSalesText = await generateTextAI(editInstruction, "Retorne SOMENTE o JSON puro e exato.");
      const jsonMatch = newSalesText.match(/\{[\s\S]*\}/);
      
      if (jsonMatch) {
        const updatedCopy = JSON.parse(jsonMatch[0]);
        let newAdUrl = generatedProduct.adUrl;

        // Se a IA mandou o prompt, vamos forjar a nova foto para o site/criativo!
        if (updatedCopy.newBackgroundPrompt) {
            setEditStatus("Gerando nova imagem Premium...");
            showToast("Gerando sua nova foto de fundo...", "success");
            const newImage = await generateImageAI(`${updatedCopy.newBackgroundPrompt}, highly detailed, 8k resolution, cinematic lighting, premium dark background.`);
            if (newImage) newAdUrl = newImage;
        }

        setEditStatus("Aplicando alterações...");
        const updatedProduct = { ...generatedProduct, salesCopy: updatedCopy, adUrl: newAdUrl };
        setGeneratedProduct(updatedProduct);
        setEditSitePrompt(''); 
        
        // Atualiza a URL hospedada se existir
        if (publishedUrl && firebaseDb && updatedProduct.id) {
           const urlObj = new URL(publishedUrl);
           const pageId = urlObj.searchParams.get('p');
           if(pageId) {
             const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
             await updateDoc(doc(firebaseDb, 'artifacts', appId, 'public', 'data', 'published_sites', pageId), { copy: updatedCopy, adUrl: newAdUrl });
           }
        }
        showToast("Site e/ou Imagens Refinados com Sucesso!", "success");
      } else { throw new Error("JSON não encontrado"); }
    } catch (e) { 
      showToast("Erro ao processar edição. Tente ser mais claro no pedido.", "error"); 
    } finally { 
      setIsEditingSite(false); 
      setEditStatus("");
    }
  };

  const handlePublishSite = async () => {
    if (!firebaseDb || !fbUser) return showToast("Aviso: Hospedagem local. Para sites reais, baixe o HTML e coloque no GitHub/Netlify.", "error");
    setIsLoading(true); setLoadingMsg("Hospedando e gerando link temporário...");
    try {
      const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
      const docRef = await addDoc(collection(firebaseDb, 'artifacts', appId, 'public', 'data', 'published_sites'), {
         data: generatedProduct.formData, copy: generatedProduct.salesCopy, cover: generatedProduct.coverUrl, adUrl: generatedProduct.adUrl, createdAt: new Date().toISOString()
      });
      const urlFinal = `${window.location.origin}${window.location.pathname}?p=${docRef.id}`;
      setPublishedUrl(urlFinal);
      showToast("Link de teste gerado com sucesso!", "success");
    } catch (e) { showToast("Erro ao publicar o site.", "error"); } finally { setIsLoading(false); }
  };

  const forceDownload = (dataURI, filename) => {
    const link = document.createElement('a'); link.href = dataURI; link.download = filename;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
  };

  const downloadEbookHTML = () => {
    if (!generatedProduct?.content) return;
    
    let contentHtml = generatedProduct.content
      .replace(/^# (.*$)/gim, '<h1 class="title">$1</h1>')
      .replace(/^## (.*$)/gim, '<h2 class="chapter">$1</h2>')
      .replace(/^### (.*$)/gim, '<h3>$1</h3>')
      .replace(/^- (.*$)/gim, '<li>$1</li>')
      .replace(/\*\*(.*?)\*\*/gim, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');

    contentHtml = contentHtml.replace(/\[(IMAGEM|IMAGE|IMAGEN)_1\]/gi, `<div class="img-container"><img src="${generatedProduct.internalImg1}" alt="Passo a Passo Prático" /></div>`);
    contentHtml = contentHtml.replace(/\[(IMAGEM|IMAGE|IMAGEN)_2\]/gi, `<div class="img-container"><img src="${generatedProduct.internalImg2}" alt="Resultado e Aplicação" /></div>`);

    const htmlString = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${formData.subNiche} - Ebook</title>
      <style>
        body { font-family: 'Helvetica Neue', Arial, sans-serif; background-color: #FAFAFA; color: #222; max-width: 800px; margin: 0 auto; padding: 5% 8%; line-height: 1.8; font-size: 18px; }
        .title { font-size: 2.8em; text-align: center; margin-bottom: 50px; color: #000; text-transform: uppercase; font-weight: 900; letter-spacing: -1px; line-height: 1.2; }
        .chapter { font-size: 2.2em; color: #000; margin-top: 70px; margin-bottom: 30px; border-bottom: 4px solid #00E57B; padding-bottom: 10px; font-weight: 900; page-break-after: avoid; }
        h3 { font-size: 1.5em; color: #333; margin-top: 40px; text-transform: uppercase; letter-spacing: 1px; font-weight: 800; }
        p { margin-bottom: 25px; text-align: justify; color: #333; font-size: 1.1em;}
        li { margin-bottom: 15px; font-size: 1.1em;}
        strong { color: #000; font-weight: 800; }
        .img-container { margin: 60px 0; text-align: center; page-break-inside: avoid; }
        .img-container img { max-width: 100%; border-radius: 16px; box-shadow: 0 20px 40px rgba(0,0,0,0.15); }
        .cover-img { max-width: 100%; height: auto; border-radius: 20px; box-shadow: 0 30px 60px rgba(0,0,0,0.3); margin-bottom: 30px; }
        
        @media print {
          body { padding: 0; background-color: white; }
          .no-print { display: none !important; }
          .img-container { page-break-inside: avoid; }
          h2, h3 { page-break-after: avoid; }
        }
        @media (max-width: 600px) {
          body { padding: 5%; font-size: 16px; }
          .title { font-size: 2.2em; }
          .chapter { font-size: 1.8em; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="background-color: #00E57B; color: #000; text-align: center; padding: 15px; font-weight: 900; position: sticky; top: 0; z-index: 1000; border-radius: 8px; margin-bottom: 40px; text-transform: uppercase; letter-spacing: 1px; box-shadow: 0 4px 15px rgba(0,0,0,0.1);">
        No Celular ou PC: Clique em Compartilhar > Imprimir > "Salvar como PDF".
      </div>
      
      <div style="text-align: center; margin-bottom: 80px; margin-top: 40px;">
         <img src="${generatedProduct.coverUrl}" class="cover-img" alt="Capa" />
         <div style="font-size: 12px; color: #888; text-transform: uppercase; letter-spacing: 3px; margin-top: 20px; font-weight: bold;">O Método Revelado • 100% Validado</div>
      </div>
      
      ${contentHtml}
      
      <div style="margin-top: 100px; padding-top: 40px; border-top: 1px solid #ddd; text-align: center; font-size: 12px; color: #999; text-transform: uppercase; font-weight: bold;">
        © Todos os direitos reservados. É proibida a cópia deste material.
      </div>
    </body>
    </html>
    `;

    const blob = new Blob([htmlString], {type: 'text/html;charset=utf-8'});
    forceDownload(URL.createObjectURL(blob), `${formData.subNiche.replace(/\s+/g, '_')}_Masterclass.html`);
  };

  const downloadImageFile = (base64Url, filename) => {
    if (!base64Url || base64Url.startsWith('http')) return showToast("Imagem indisponível. Tente regerar.", "error");
    forceDownload(base64Url, filename);
  };

  const downloadHTMLSite = () => {
    if(!generatedProduct) return;
    const currentLink = formatLink(generatedProduct.formData.checkoutLink || '#');
    // Usa a imagem dinâmica de Ad (fundo) que reflete o pedido/nicho exato
    const bgImage = generatedProduct.adUrl || generatedProduct.coverUrl;
    
    const htmlContent = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${generatedProduct.salesCopy.headline}</title><script src="https://cdn.tailwindcss.com"></script><link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;500;800;900&display=swap" rel="stylesheet"><style>body { font-family: 'Inter', sans-serif; background-color: #050505; color: #fff; scroll-behavior: smooth; } .btn-glow { box-shadow: 0 0 40px rgba(0, 229, 123, 0.4); transition: all 0.3s ease; } .btn-glow:hover { box-shadow: 0 0 60px rgba(0, 229, 123, 0.6); transform: scale(1.05); } .glass { background: rgba(10, 10, 10, 0.6); backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px); border: 1px solid rgba(255, 255, 255, 0.08); box-shadow: 0 20px 40px rgba(0,0,0,0.4); }</style></head><body class="antialiased overflow-x-hidden">
    
    <header class="relative min-h-screen flex flex-col items-center justify-center text-center p-6 overflow-hidden bg-[#050505]">
        <!-- Fundo Cinematrográfico Baseado no Nicho/Edit -->
        <div class="absolute inset-0 bg-black/70 z-0"></div>
        <div class="absolute inset-0 bg-cover bg-center opacity-30 blur-[60px] z-0 scale-110" style="background-image: url('${bgImage}')"></div>
        <div class="absolute inset-0 bg-gradient-to-t from-[#050505] via-transparent to-[#050505]/80 z-0"></div>
        
        <div class="relative z-10 max-w-5xl mx-auto flex flex-col items-center mt-10">
          <span class="inline-flex items-center gap-2 px-5 py-2 rounded-full border border-[#00E57B]/40 bg-[#00E57B]/10 text-[#00E57B] font-black text-xs tracking-[0.2em] uppercase mb-8 shadow-[0_0_30px_rgba(0,229,123,0.2)]">
             <span class="w-2 h-2 bg-[#00E57B] rounded-full animate-pulse"></span> ACESSO EXCLUSIVO
          </span>
          
          <h1 class="text-4xl sm:text-6xl md:text-[5.5rem] font-black mb-8 leading-[1.05] tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white to-gray-400 drop-shadow-2xl">
            ${generatedProduct.salesCopy.headline}
          </h1>
          
          <p class="text-lg md:text-2xl text-gray-300 mb-12 max-w-3xl font-light leading-relaxed">
            ${generatedProduct.salesCopy.subheadline}
          </p>
          
          <a href="${currentLink}" class="w-full sm:w-auto px-12 py-6 bg-gradient-to-r from-[#00E57B] to-[#00A859] text-black rounded-full font-black text-xl md:text-2xl btn-glow flex items-center justify-center gap-3 uppercase tracking-wide">
            ADQUIRIR AGORA — ${formData.currency} ${formData.price}
          </a>
          
          <div class="mt-8 flex items-center gap-2 text-gray-400 font-medium text-sm">
            <svg class="w-5 h-5 text-[#00E57B]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
            Pagamento 100% Seguro. ${generatedProduct.salesCopy.guarantee}
          </div>
        </div>
    </header>

    <section class="py-24 md:py-32 bg-[#050505] relative z-10 px-6 border-t border-white/5">
        <div class="absolute inset-0 bg-cover bg-center opacity-5 blur-[100px] z-0" style="background-image: url('${bgImage}')"></div>
        <div class="max-w-6xl mx-auto relative z-10">
          <div class="text-center mb-20">
            <h2 class="text-3xl md:text-5xl font-black mb-4">O Que Você Vai Descobrir</h2>
            <p class="text-gray-500">A estrutura secreta passo a passo.</p>
          </div>
          
          <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
            ${generatedProduct.salesCopy.modules.map((mod, i) => `
              <div class="glass rounded-[2rem] p-8 hover:border-[#00E57B]/40 hover:-translate-y-2 transition-all duration-300 relative overflow-hidden group">
                <div class="absolute top-0 right-0 w-32 h-32 bg-[#00E57B]/5 rounded-full blur-2xl group-hover:bg-[#00E57B]/20 transition-colors"></div>
                <span class="text-[#00E57B] text-sm font-black uppercase tracking-widest block mb-4">${mod.chapter}</span>
                <h3 class="text-2xl font-bold mb-4 text-white">${mod.title}</h3>
                <p class="text-gray-400 text-sm leading-relaxed">${mod.desc}</p>
              </div>
            `).join('')}
          </div>
          
          <div class="mt-24 text-center">
             <a href="${currentLink}" class="inline-block px-12 py-6 bg-[#0a0a0a] border border-[#00E57B]/30 hover:bg-[#111] text-[#00E57B] hover:text-[#00E57B] rounded-full font-black text-xl transition-all uppercase tracking-widest hover:border-[#00E57B] hover:shadow-[0_0_40px_rgba(0,229,123,0.2)]">
               Quero Ter Acesso ao Método
             </a>
          </div>
        </div>
    </section>
    </body></html>`;
    
    forceDownload(URL.createObjectURL(new Blob([htmlContent], {type: 'text/html;charset=utf-8'})), `site_vendas_${formData.subNiche.replace(/\s+/g, '')}.html`);
  };

  const formatLink = (url) => url && !/^https?:\/\//i.test(url) ? 'https://' + url.trim() : (url ? url.trim() : '');
  const getFacebookSearchLink = (query) => `https://www.facebook.com/search/groups/?q=${encodeURIComponent(query)}`;

  if (livePageData) return <SalesPagePreview data={livePageData.data} copy={livePageData.copy} cover={livePageData.cover} adUrl={livePageData.adUrl} formatLink={formatLink} onClose={() => {}} isLiveMode={true} showToast={showToast} />;

  const renderMainContent = () => {
    if (viewingSalesPage && generatedProduct) return <SalesPagePreview data={generatedProduct.formData} copy={generatedProduct.salesCopy} cover={generatedProduct.coverUrl} adUrl={generatedProduct.adUrl} formatLink={formatLink} onClose={() => setViewingSalesPage(false)} isLiveMode={false} showToast={showToast} />;
    if (readingEbook && generatedProduct) return <EbookReaderModal content={generatedProduct.content} title={formData.subNiche} product={generatedProduct} onClose={() => setReadingEbook(false)} />;
    
    if (isLoading) {
      return (
        <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center text-center p-6 relative z-50">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-[#00E57B]/10 via-[#050505] to-[#050505]"></div>
          <div className="w-24 h-24 md:w-32 md:h-32 border-[4px] border-white/5 border-t-[#00E57B] rounded-full animate-spin mb-10 shadow-[0_0_80px_rgba(0,229,123,0.3)] z-10"></div>
          <h2 className="text-2xl md:text-4xl font-black text-white mb-6 animate-pulse z-10">{loadingMsg}</h2>
          <p className="text-gray-400 z-10 font-light mt-2 max-w-md">Gerando Copywritings agressivos, design Glassmorphism e artes ricas em conversão.</p>
        </div>
      );
    }

    return (
      <div className="flex flex-col h-screen bg-[#050505] text-white font-sans overflow-hidden">
        
        <header className="h-20 flex items-center justify-between px-6 md:px-10 border-b border-white/5 bg-[#050505]/95 backdrop-blur-xl shrink-0 z-40">
           <div className="flex items-center gap-3 cursor-pointer" onClick={() => {setActiveTab('dashboard'); setStep(0);}}>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00E57B] to-[#00A859] flex items-center justify-center shadow-[0_0_20px_rgba(0,229,123,0.4)]"><Zap className="w-5 h-5 text-black" fill="currentColor" /></div>
              <span className="font-black text-2xl tracking-tighter">EbookIA<span className="text-[#00E57B]"> PRO MAX</span></span>
           </div>
           
           <div className="flex items-center gap-2 md:gap-4 overflow-x-auto hide-scrollbar">
              <TopNavBtn label="Início" active={activeTab === 'dashboard' && step === 0} onClick={() => {setActiveTab('dashboard'); setStep(0);}} />
              {generatedProduct && <TopNavBtn label="Meu Produto" active={activeTab === 'dashboard' && step === 8} onClick={() => {setActiveTab('dashboard'); setStep(8);}} highlight />}
              <TopNavBtn label="Criar Infoproduto" active={activeTab === 'create'} onClick={startCreation} highlight />
              <TopNavBtn label="Meus Ebooks" active={activeTab === 'history'} onClick={() => setActiveTab('history')} />
           </div>
        </header>

        <main className="flex-1 overflow-y-auto pb-12 scroll-smooth relative"> 
          <div className="absolute top-[-20%] right-[-10%] w-[60%] h-[60%] bg-[#00E57B]/5 rounded-full blur-[150px] pointer-events-none -z-10"></div>
          <div className="absolute bottom-[-20%] left-[-10%] w-[60%] h-[60%] bg-[#00E57B]/5 rounded-full blur-[150px] pointer-events-none -z-10"></div>
          
          {activeTab === 'dashboard' && step === 0 && (
             <div className="animate-in fade-in duration-1000 max-w-7xl mx-auto px-6 py-12 md:py-24 flex flex-col lg:flex-row items-center gap-16">
                <div className="flex-1 text-center lg:text-left z-10">
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#00E57B]/30 bg-[#00E57B]/10 text-[#00E57B] font-black text-xs tracking-[0.3em] uppercase mb-8 shadow-[0_0_20px_rgba(0,229,123,0.2)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00E57B] animate-pulse"></span> IA Copywriter Suprema
                  </div>
                  <h1 className="text-5xl sm:text-6xl md:text-8xl font-black tracking-tighter mb-8 leading-[1.05]">
                    Infoprodutos <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00E57B] to-[#00A859]">Altamente Lucrativos.</span>
                  </h1>
                  <p className="text-lg md:text-2xl text-gray-400 mb-12 font-light max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                    E-books com dicas caseiras secretas e sites cinematográficos (Glassmorphism) editáveis em 1 clique.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-5 justify-center lg:justify-start">
                    <button onClick={startCreation} className="px-12 py-6 bg-[#00E57B] text-black rounded-full font-black text-xl hover:scale-105 transition-transform flex justify-center items-center gap-3 shadow-[0_0_40px_rgba(0,229,123,0.4)]">INICIAR CRIAÇÃO <ArrowRight className="w-6 h-6"/></button>
                  </div>
                </div>
             </div>
          )}

          {}
          {activeTab === 'dashboard' && step === 8 && generatedProduct && (
            <div className="p-6 md:p-10 animate-in fade-in duration-500 max-w-7xl mx-auto">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10 border-b border-white/5 pb-8">
                 <div>
                    <h2 className="text-4xl md:text-5xl font-black text-white flex items-center gap-3"><Star className="text-yellow-500 w-10 h-10"/> Negócio Digital Pronto</h2>
                    <p className="text-gray-400 mt-2 text-lg">Os 3 pilares do seu infoproduto milionário foram forjados.</p>
                 </div>
                 <div className="flex gap-3 bg-[#111] p-3 rounded-2xl border border-white/10 overflow-x-auto">
                    <button onClick={() => translateProduct('Inglês', '$', 0.20)} className="px-5 py-3 hover:bg-white/10 rounded-xl text-sm font-bold flex items-center gap-2 transition-colors whitespace-nowrap">🇺🇸 Traduzir EN</button>
                    <button onClick={() => translateProduct('Espanhol', '€', 0.18)} className="px-5 py-3 hover:bg-white/10 rounded-xl text-sm font-bold flex items-center gap-2 transition-colors whitespace-nowrap">🇪🇸 Traduzir ES</button>
                 </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <DashboardCard title="1. O E-book (O Segredo)" subtitle="Enciclopédia ilustrada com dicas preciosas do Nicho">
                    <div className="flex flex-col sm:flex-row gap-6 mb-6">
                      <img src={generatedProduct.coverUrl} className="w-full sm:w-36 h-56 sm:h-48 rounded-2xl object-cover shadow-2xl border border-white/10" alt="Capa" />
                      <div className="flex-1 flex flex-col justify-center">
                        <h4 className="font-bold text-xl text-white mb-2">{formData.subNiche}</h4>
                        <p className="text-sm text-gray-400 mb-4 leading-relaxed line-clamp-3">A Copy secreta já está inserida. O guia agora detalha o passo a passo com as imagens dinâmicas e dicas vitais.</p>
                        <button onClick={() => setReadingEbook(true)} className="w-fit px-5 py-3 bg-[#00E57B]/10 text-[#00E57B] hover:bg-[#00E57B]/20 rounded-xl font-bold text-sm transition-colors border border-[#00E57B]/30">Ler Ebook no App</button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 mt-auto">
                      <button onClick={downloadEbookHTML} className="w-full py-4 bg-white text-black rounded-xl font-bold text-sm shadow-md hover:bg-gray-200 flex justify-center items-center gap-2"><DownloadCloud className="w-4 h-4"/> Baixar E-book (PDF)</button>
                      <button onClick={() => downloadImageFile(generatedProduct.coverUrl, `Capa_Ebook.png`)} className="w-full py-4 bg-[#111] hover:bg-[#222] border border-white/10 rounded-xl font-bold text-sm text-white flex justify-center items-center gap-2"><ImageIcon className="w-4 h-4"/> Baixar Capa</button>
                    </div>
                  </DashboardCard>

                  <div className="flex flex-col gap-6">
                    <DashboardCard title="2. Landing Page (Glassmorphism)" subtitle="Pronto para hospedar grátis no GitHub, Netlify ou Vercel">
                        
                        <div className="bg-[#111] p-5 rounded-2xl border border-white/10 mb-6 focus-within:border-[#00E57B] transition-colors shadow-inner">
                           <label className="text-xs text-[#00E57B] font-black uppercase mb-3 block flex items-center gap-2"><LinkIcon className="w-4 h-4"/> Link de Pagamento (Checkout Cakto/Kiwify)</label>
                           <input 
                             type="url" 
                             value={generatedProduct.formData.checkoutLink || ''} 
                             onChange={(e) => updateCheckoutLink(e.target.value)}
                             placeholder="Cole seu link de checkout aqui (Ex: https://pay.kiwify...)"
                             className="w-full bg-black border border-white/5 rounded-xl p-4 text-white outline-none focus:ring-1 ring-[#00E57B]"
                           />
                           <p className="text-[10px] text-gray-500 mt-2">Assim que você colar, todos os botões do site de vendas passam a funcionar e levam o cliente pro pagamento.</p>
                        </div>

                        {publishedUrl ? (
                           <div className="mb-6 p-4 bg-[#00E57B]/10 border border-[#00E57B]/30 rounded-2xl">
                             <span className="text-xs font-bold text-[#00E57B] uppercase mb-2 block">Link de Teste Gerado!</span>
                             <div className="flex items-center gap-2">
                               <input type="text" readOnly value={publishedUrl} className="flex-1 bg-black text-sm text-white p-3 rounded-xl outline-none" />
                               <button onClick={() => {navigator.clipboard.writeText(publishedUrl); showToast("Link do site copiado!", "success")}} className="p-3 bg-[#111] hover:bg-white/10 rounded-xl transition-colors text-white"><Copy className="w-5 h-5"/></button>
                               <a href={publishedUrl} target="_blank" rel="noopener noreferrer" className="p-3 bg-[#00E57B] text-black rounded-xl hover:opacity-90"><ExternalLink className="w-5 h-5"/></a>
                             </div>
                           </div>
                        ) : (
                           <button onClick={handlePublishSite} className="w-full py-4 mb-4 bg-gradient-to-r from-[#00E57B] to-[#00A859] hover:opacity-90 rounded-2xl font-black text-black text-sm flex justify-center items-center gap-2 shadow-[0_0_20px_rgba(0,229,123,0.3)] transition-transform hover:scale-[1.02]">
                              <Share2 className="w-5 h-5"/> Gerar Link de Teste no App
                           </button>
                        )}

                        <div className="flex gap-3 mb-6">
                          <button onClick={() => setViewingSalesPage(true)} className="flex-1 py-4 bg-[#222] hover:bg-[#333] border border-white/10 rounded-2xl font-bold text-white text-sm flex justify-center items-center gap-2 transition-colors">
                            <Monitor className="w-5 h-5"/> Abrir Visualização no App
                          </button>
                          <button onClick={downloadHTMLSite} className="flex-1 bg-white text-black hover:bg-gray-200 border border-white/10 rounded-2xl font-black text-sm flex justify-center items-center transition-colors" title="Baixar Arquivo HTML Definitivo">
                            <Code className="w-5 h-5 mr-2"/> Baixar HTML (Hospedar Livre)
                          </button>
                        </div>
                        
                        <div className="bg-[#111] rounded-2xl p-5 border border-white/5 relative">
                           {editStatus && (
                             <div className="absolute inset-0 bg-[#111]/90 backdrop-blur-sm rounded-2xl flex items-center justify-center z-10">
                               <span className="text-[#00E57B] font-bold text-sm flex items-center gap-2"><RefreshCw className="w-4 h-4 animate-spin"/> {editStatus}</span>
                             </div>
                           )}
                           <div className="flex items-center gap-2 mb-3"><Edit3 className="w-4 h-4 text-gray-400" /><span className="text-sm font-bold text-gray-300">Refinar Site com IA (Troca Textos/Fundo)</span></div>
                           <textarea placeholder="Ex: Mude a headline para X e coloque a foto de fundo de uma mansão..." value={editSitePrompt} onChange={(e) => setEditSitePrompt(e.target.value)} className="w-full bg-black border border-white/10 rounded-xl p-4 text-sm text-white focus:border-[#00E57B] outline-none resize-none h-20 mb-3" />
                           <button onClick={handleEditSalesPage} disabled={!!editStatus || !editSitePrompt.trim()} className="w-full py-3 bg-white/10 hover:bg-white/20 text-white rounded-xl text-sm font-bold transition-colors disabled:opacity-50 flex justify-center items-center gap-2">
                             <Wand2 className="w-4 h-4 text-[#00E57B]" /> Atualizar Site
                           </button>
                        </div>
                    </DashboardCard>
                  </div>

                  <DashboardCard title="3. Criativo para Anúncios (Ads)" subtitle="Imagem exclusiva (também usada no fundo do Site)" fullWidth>
                    <div className="flex flex-col md:flex-row gap-8">
                      <div className="md:w-1/3 flex flex-col gap-4">
                        <div className="aspect-[4/5] rounded-[2rem] overflow-hidden border border-white/10 shadow-2xl relative">
                           <img src={generatedProduct.adUrl} className="w-full h-full object-cover" alt="Criativo Ads" />
                           <div className="absolute top-4 left-4 bg-[#1877F2] text-white text-[10px] font-black px-3 py-1.5 rounded-lg uppercase tracking-wider shadow-lg">Facebook Ads</div>
                        </div>
                        <button onClick={() => downloadImageFile(generatedProduct.adUrl, 'Criativo_Ads.png')} className="w-full py-4 bg-[#111] hover:bg-[#222] border border-white/10 rounded-xl font-bold text-sm flex justify-center items-center gap-2"><DownloadCloud className="w-4 h-4"/> Baixar Imagem Base</button>
                      </div>
                      <div className="md:w-2/3 flex flex-col justify-center">
                        <div className="bg-[#111] border border-white/5 rounded-3xl p-8 h-full flex flex-col justify-center">
                           <h4 className="font-bold text-xl text-white mb-2 flex items-center gap-2"><Sparkles className="w-5 h-5 text-[#00E57B]"/> Dica Black Hat</h4>
                           <p className="text-gray-400 text-sm mb-8 leading-relaxed">
                             Esta imagem blindada sobre o nicho está agora sendo usada como o <strong>fundo de alto luxo da sua Landing Page</strong>. Se o robô não adicionou texto 3D chamativo, você pode baixar ela pura aqui e colocar uma fonte gigante verde neon no Canva para rodar no Face Ads!
                           </p>

                           <div className="flex items-center gap-4 mb-4">
                              <div className="w-12 h-12 bg-[#1877F2]/20 rounded-xl flex items-center justify-center"><Users className="text-[#1877F2] w-6 h-6" /></div>
                              <div><h4 className="font-bold text-lg text-white">Comunidades de Divulgação</h4></div>
                           </div>
                           <div className="space-y-3">
                              <GroupLink title={`Pesquisar Grupos: ${formData.niche}`} link={getFacebookSearchLink(`Tudo sobre ${formData.niche}`)} />
                              <GroupLink title={`Resultados em: ${formData.subNiche}`} link={getFacebookSearchLink(`Resultados ${formData.subNiche}`)} />
                           </div>
                        </div>
                      </div>
                    </div>
                  </DashboardCard>
              </div>
              
              <div className="mt-20 pb-12 text-center">
                <button onClick={() => { setActiveTab('dashboard'); setStep(0); }} className="text-gray-500 hover:text-white transition-colors text-sm flex items-center gap-2 mx-auto uppercase tracking-widest font-bold"><ArrowLeft className="w-4 h-4" /> Voltar ao Início</button>
              </div>
            </div>
          )}

          {}
          {activeTab === 'history' && (
             <div className="p-6 md:p-10 animate-in fade-in duration-500 max-w-7xl mx-auto w-full">
               <h1 className="text-4xl md:text-5xl font-black mb-4 text-white flex items-center gap-4"><History className="w-10 h-10 text-[#00E57B]"/> Histórico de Ebooks</h1>
               
               {userHistory.length === 0 ? (
                 <div className="text-center p-16 bg-[#111] rounded-[3rem] border border-white/5 mt-8">
                   <h3 className="text-2xl font-bold mb-2">Nenhum produto gerado.</h3>
                 </div>
               ) : (
                 <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 mt-8">
                   {userHistory.map((item, index) => (
                     <div key={index} className="bg-[#0a0a0a] border border-white/10 rounded-[2rem] p-5 shadow-xl hover:border-[#00E57B]/50 transition-all flex flex-col group cursor-pointer" onClick={() => { setGeneratedProduct(item); setFormData(item.formData || formData); setActiveTab('dashboard'); setStep(8); }}>
                       <img src={item.coverUrl} className="w-full h-40 object-cover rounded-xl mb-4 border border-white/5 group-hover:scale-105 transition-transform" alt="Cover" />
                       <h3 className="text-lg font-bold text-white mb-2 leading-tight line-clamp-2">{item.formData?.subNiche || "Produto S/ Nome"}</h3>
                       <p className="text-xs text-[#00E57B] font-black uppercase mb-4">{item.formData?.currency || 'R$'} {item.formData?.price || "0,00"}</p>
                       <button className="mt-auto w-full py-3 bg-white/5 group-hover:bg-[#00E57B] group-hover:text-black text-white font-bold rounded-xl text-xs transition-colors">Acessar Arquivos</button>
                     </div>
                   ))}
                 </div>
               )}
             </div>
          )}

          {}
          {activeTab === 'create' && step > 0 && step < 8 && (
            <div className="p-6 md:p-10 max-w-4xl mx-auto w-full">
              
              <div className="w-full h-1.5 bg-white/10 rounded-full mb-10 relative overflow-hidden"><div className="absolute top-0 left-0 h-full bg-[#00E57B] transition-all" style={{ width: `${(step / 6) * 100}%` }}></div></div>

              <div className="animate-in fade-in slide-in-from-bottom-8">
                
                {step === 1 && (
                  <StepContainer title="Selecione o Grande Nicho" subtitle="Qual mercado vamos dominar?">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                      {Object.keys(NICHES).map(niche => (<SelectionCard key={niche} title={niche} selected={formData.niche === niche} onClick={() => setFormData({ ...formData, niche, subNiche: '' })} icon={<Target className="w-5 h-5" />} />))}
                    </div>
                    <div className="bg-[#111] p-6 rounded-3xl border border-white/10 mt-8 focus-within:border-[#00E57B] transition-colors">
                       <label className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3 block flex items-center gap-2"><PenTool className="w-4 h-4"/> Ou Escreva o Seu Nicho Manualmente</label>
                       <div className="flex gap-3">
                          <input type="text" placeholder="Ex: Alimentação Natural..." value={customInput} onChange={(e)=>setCustomInput(e.target.value)} className="w-full bg-black rounded-xl p-4 text-white outline-none border border-white/5" />
                          <button onClick={handleCustomInputSubmit} className="px-6 bg-[#00E57B] text-black font-bold rounded-xl transition-colors">Avançar</button>
                       </div>
                    </div>
                  </StepContainer>
                )}
                {step === 2 && (
                  <StepContainer title="O Que Vamos Ensinar?" subtitle={`Qual é a solução/dor exata dentro de ${formData.niche}?`}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                      {(NICHES[formData.niche] || []).map(sub => (<SelectionCard key={sub} title={sub} selected={formData.subNiche === sub} onClick={() => setFormData({ ...formData, subNiche: sub })} icon={<CheckCircle className="w-5 h-5" />} />))}
                    </div>
                    <div className="bg-[#111] p-6 rounded-3xl border border-white/10 mt-8 focus-within:border-[#00E57B] transition-colors">
                       <label className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3 block flex items-center gap-2"><PenTool className="w-4 h-4"/> Ou Escreva a Dor Manualmente</label>
                       <div className="flex gap-3">
                          <input type="text" placeholder="Ex: Como Acabar com a Acne..." value={customInput} onChange={(e)=>setCustomInput(e.target.value)} className="w-full bg-black rounded-xl p-4 text-white outline-none border border-white/5" />
                          <button onClick={handleCustomInputSubmit} className="px-6 bg-[#00E57B] text-black font-bold rounded-xl transition-colors">Avançar</button>
                       </div>
                    </div>
                  </StepContainer>
                )}

                {step === 3 && (
                  <StepContainer title="Tamanho do E-book" subtitle="Deixe a IA criar o tamanho perfeito para esgotar o assunto, ou decida você.">
                    <div className="flex flex-col gap-6">
                      <div 
                        onClick={() => setFormData({...formData, chaptersCount: 'auto'})}
                        className={`cursor-pointer rounded-[2.5rem] p-8 border transition-all flex items-center gap-6 ${formData.chaptersCount === 'auto' ? 'bg-[#00E57B]/10 border-[#00E57B]' : 'bg-[#0a0a0a] border-white/10 hover:border-[#00E57B]/50'}`}
                      >
                         <div className="w-16 h-16 bg-gradient-to-br from-[#00E57B] to-[#00A859] rounded-2xl flex items-center justify-center shrink-0 shadow-[0_0_30px_rgba(0,229,123,0.3)]">
                            <Sparkles className="w-8 h-8 text-black" />
                         </div>
                         <div>
                            <h3 className="text-2xl font-black text-white mb-1">IA Decide (Recomendado)</h3>
                            <p className="text-gray-400 text-sm">O robô criará os capítulos exatos para o e-book se tornar a bíblia do nicho.</p>
                         </div>
                      </div>

                      <div className="flex items-center gap-4 py-2">
                        <div className="flex-1 h-px bg-white/10"></div>
                        <span className="text-xs text-gray-500 font-black uppercase tracking-widest">Ou escolha manualmente</span>
                        <div className="flex-1 h-px bg-white/10"></div>
                      </div>

                      <div className={`rounded-[2.5rem] p-8 border transition-all flex flex-col sm:flex-row items-center gap-6 ${formData.chaptersCount !== 'auto' ? 'bg-[#111] border-white/30' : 'bg-[#0a0a0a] border-white/5'}`}>
                         <div className="flex-1 text-center sm:text-left">
                            <h3 className="text-xl font-bold text-white mb-1">Número Exato</h3>
                            <p className="text-gray-500 text-sm">Digite quantos capítulos imensos seu e-book vai ter.</p>
                         </div>
                         <div className="flex items-center gap-3">
                            <input 
                              type="number" 
                              min="1" 
                              max="100" 
                              placeholder="Ex: 10"
                              value={formData.chaptersCount === 'auto' ? '' : formData.chaptersCount}
                              onChange={(e) => setFormData({...formData, chaptersCount: parseInt(e.target.value) || 1})}
                              onClick={() => setFormData({...formData, chaptersCount: formData.chaptersCount === 'auto' ? 5 : formData.chaptersCount})}
                              className="w-24 md:w-32 bg-black border border-white/20 rounded-2xl p-5 text-center text-3xl font-black text-white outline-none focus:border-[#00E57B] transition-colors"
                            />
                            <span className="text-gray-400 font-bold">Capítulos</span>
                         </div>
                       </div>
                    </div>
                  </StepContainer>
                )}

                {step === 4 && (
                  <StepContainer title="Dores Ocultas do Cliente" subtitle="Conte mais sobre o cliente que vai comprar isso.">
                    <textarea className="w-full h-40 bg-[#0a0a0a] rounded-[2rem] p-8 text-xl border border-white/10 focus:border-[#00E57B] outline-none resize-none shadow-2xl transition-colors" placeholder="Ex: Pessoas com baixa autoestima por causa de espinhas no rosto e querem resolver isso em casa..." value={formData.audience} onChange={(e) => setFormData({ ...formData, audience: e.target.value })}></textarea>
                  </StepContainer>
                )}

                {step === 5 && (
                  <StepContainer title="Valor do Conhecimento" subtitle="A IA fará o cálculo do preço psicológico ideal.">
                    <div className="space-y-8">
                       {formData.price ? (
                         <div className="bg-[#0a0a0a] border border-white/10 rounded-[2.5rem] p-8 flex justify-center items-center gap-4"><span className="text-4xl text-gray-500 font-bold">{formData.currency}</span><input type="text" value={formData.price} onChange={(e) => setFormData({...formData, price: e.target.value})} className="bg-transparent text-6xl md:text-8xl font-black text-white outline-none w-48 md:w-64 text-center tracking-tighter" /></div>
                       ) : (
                          <div className="flex justify-center py-10">
                            <button onClick={fetchSuggestedPrice} className="w-48 h-48 rounded-[3rem] bg-[#00E57B] hover:scale-105 transition-transform flex flex-col items-center justify-center shadow-[0_0_50px_rgba(0,229,123,0.4)]">
                              <TrendingUp className="w-12 h-12 text-black mb-3" /><span className="font-black text-xl text-black">Calcular Valor</span>
                            </button>
                          </div>
                       )}
                    </div>
                  </StepContainer>
                )}

                {step === 6 && (
                  <StepContainer title="Revisão Final" subtitle="Confirme os dados antes do Copywriter Virtual entrar em ação.">
                    <div className="bg-[#0a0a0a] border border-white/10 rounded-[2.5rem] p-10 space-y-6 shadow-2xl relative overflow-hidden">
                      <SummaryItem label="Nicho / Tema" value={`${formData.niche} - ${formData.subNiche}`} />
                      <SummaryItem label="Tamanho" value={formData.chaptersCount === 'auto' ? "Masterclass Ilimitada" : `${formData.chaptersCount} Capítulos Exaustivos`} />
                      <SummaryItem label="Preço Sugerido" value={`${formData.currency} ${formData.price}`} highlight />
                    </div>
                  </StepContainer>
                )}
              </div>

              <div className="mt-12 flex items-center justify-between border-t border-white/5 pt-8">
                {step > 1 ? <button onClick={handleBack} className="px-6 py-4 text-gray-400 font-bold text-base hover:text-white flex items-center gap-2"><ArrowLeft className="w-5 h-5"/> Voltar</button> : <div/>}
                <button onClick={(step === 5 && !formData.price) ? fetchSuggestedPrice : step === 6 ? generateFullProduct : handleNext} className="px-12 py-5 bg-white text-black font-black rounded-full text-xl shadow-[0_0_30px_rgba(255,255,255,0.2)] hover:scale-105 transition-transform flex items-center gap-3">
                  {step === 6 ? "GERAR IMPÉRIO COM IA" : "Continuar"} <ChevronRight className="w-6 h-6"/>
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  };

  return (
    <div className="bg-[#050505] min-h-screen text-white font-sans">
      {renderMainContent()}
      
      {toast && (
        <div className={`fixed top-6 left-1/2 transform -translate-x-1/2 z-[9999] px-6 py-3 rounded-full font-bold text-sm shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-5 ${toast.type === 'error' ? 'bg-[#FF0055] text-white' : 'bg-[#00E57B] text-black'}`}>
           {toast.type === 'error' ? <X className="w-5 h-5" /> : <Check className="w-5 h-5" />}
           {toast.message}
        </div>
      )}
    </div>
  );
}

function TopNavBtn({ label, active, onClick, highlight }) {
  return (
    <button onClick={onClick} className={`px-4 py-2 rounded-full font-bold text-sm transition-all whitespace-nowrap ${active ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white'} ${highlight && !active ? 'border border-[#00E57B]/30 text-[#00E57B]' : ''}`}>
      {label}
    </button>
  );
}

function StepContainer({ title, subtitle, children }) {
  return (<div><h2 className="text-4xl md:text-6xl font-black mb-4 tracking-tighter">{title}</h2><p className="text-base md:text-xl text-gray-400 mb-10 font-light leading-relaxed">{subtitle}</p>{children}</div>);
}

function SelectionCard({ title, desc, selected, onClick, icon }) {
  return (
    <div onClick={onClick} className={`cursor-pointer rounded-[2rem] p-6 border transition-all ${selected ? 'bg-[#111] border-[#00E57B] transform -translate-y-1' : 'bg-[#0a0a0a] border-white/5 hover:bg-[#111]'}`}>
      <div className={`mb-4 w-12 h-12 rounded-xl flex items-center justify-center ${selected ? 'bg-[#00E57B]/20 text-[#00E57B]' : 'bg-white/5 text-gray-500'}`}>{icon}</div>
      <h3 className="text-xl font-bold mb-1 text-white">{title}</h3>
      {desc && <p className="text-xs text-gray-500">{desc}</p>}
    </div>
  );
}

function SummaryItem({ label, value, highlight }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between py-4 border-b border-white/5 last:border-0">
      <span className="text-gray-500 font-bold text-sm uppercase">{label}</span>
      <span className={`text-xl font-black text-right ${highlight ? 'text-[#00E57B] text-3xl' : 'text-white'}`}>{value}</span>
    </div>
  );
}

function DashboardCard({ title, subtitle, fullWidth, children }) {
  return (
    <div className={`bg-[#0a0a0a] border border-white/10 rounded-[2.5rem] p-8 relative shadow-2xl flex flex-col ${fullWidth ? 'md:col-span-2' : ''}`}>
      <div className="mb-8"><h3 className="text-2xl font-black text-white mb-2">{title}</h3><p className="text-gray-500 text-sm">{subtitle}</p></div>
      {children}
    </div>
  );
}

function GroupLink({ title, link }) {
  return (
    <a href={link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between p-4 bg-[#111] border border-white/5 rounded-2xl hover:border-[#1877F2]/50 transition-colors group">
      <span className="font-bold text-gray-200 group-hover:text-white text-sm">{title}</span>
      <ExternalLink className="w-5 h-5 text-gray-600 group-hover:text-[#1877F2]" />
    </a>
  );
}

function EbookReaderModal({ content, title, product, onClose }) {
  const renderContent = () => {
    return content.split('\n').map((line, i) => {
      const tLine = line.trim();
      
      if (tLine.startsWith('### ')) return <h4 key={i} className="text-xl font-bold text-[#00E57B] mt-10 mb-4 uppercase tracking-[0.1em]">{tLine.replace('### ', '')}</h4>;
      if (tLine.startsWith('## ')) return <h3 key={i} className="text-3xl md:text-4xl font-black text-white mt-16 mb-8 pb-4 border-b border-white/10 flex items-center gap-4"><span className="w-8 md:w-10 h-1.5 bg-[#00E57B] inline-block shrink-0"></span>{tLine.replace('## ', '')}</h3>;
      if (tLine.startsWith('# ')) return <h2 key={i} className="text-5xl md:text-7xl font-black text-center text-white my-20 leading-tight tracking-tighter">{tLine.replace('# ', '')}</h2>;
      if (tLine.startsWith('- ')) return <li key={i} className="ml-8 mb-4 text-gray-300 text-xl font-light leading-relaxed">{tLine.replace('- ', '')}</li>;
      
      // Renderizar Imagens Internas
      if (tLine.includes('[IMAGEM_1]')) {
        return (
          <div key={i} className="my-16 p-4 bg-[#111] border border-white/5 rounded-2xl relative">
             <img src={product.internalImg1 || PREMIUM_THUMBNAILS[1]} className="w-full h-[400px] md:h-[500px] object-cover rounded-xl" alt="Aplicação Prática" />
             <div className="flex justify-between items-center mt-6 px-4">
                <span className="text-xs font-black text-[#00E57B] uppercase tracking-widest">A Prática do Método</span>
             </div>
          </div>
        );
      }
      if (tLine.includes('[IMAGEM_2]')) {
        return (
          <div key={i} className="my-16 p-4 bg-[#111] border border-white/5 rounded-2xl relative">
             <img src={product.internalImg2 || PREMIUM_THUMBNAILS[2]} className="w-full h-[400px] md:h-[500px] object-cover rounded-xl" alt="Resultado e Transformação" />
             <div className="flex justify-between items-center mt-6 px-4">
                <span className="text-xs font-black text-[#00E57B] uppercase tracking-widest">Resultado Final</span>
             </div>
          </div>
        );
      }
      if (tLine === '') return <div key={i} className="h-6"></div>;
      
      const parts = tLine.split(/(\*\*.*?\*\*)/g);
      const formattedLine = parts.map((part, index) => part.startsWith('**') && part.endsWith('**') ? <strong key={index} className="text-white font-bold">{part.slice(2, -2)}</strong> : part);
      return <p key={i} className="text-gray-300 text-lg md:text-xl leading-[1.9] mb-8 font-light text-justify">{formattedLine}</p>;
    });
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-xl flex justify-center overflow-y-auto">
      <div className="fixed top-0 w-full h-20 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-white/5 z-50 px-6 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-[#00E57B]/10 rounded-full flex items-center justify-center shrink-0"><BookOpen className="w-5 h-5 text-[#00E57B]" /></div>
          <div className="flex flex-col hidden sm:flex"><span className="font-black text-xs text-white uppercase tracking-widest">Leitura do Ebook</span></div>
        </div>
        <button onClick={onClose} className="px-6 py-3 bg-[#111] hover:bg-white hover:text-black transition-colors text-white rounded-full text-xs font-bold flex items-center gap-2 border border-white/10"><X className="w-4 h-4"/> Fechar E-book</button>
      </div>
      
      <div className="w-full max-w-4xl bg-[#0a0a0a] min-h-screen mt-28 mb-20 relative z-0 rounded-xl border border-white/5">
        <div className="w-full h-2 md:h-3 bg-[#00E57B] rounded-t-xl shadow-[0_0_30px_rgba(0,229,123,0.5)]"></div>
        <div className="p-8 md:p-24 lg:p-32">
           <div className="flex flex-col items-center gap-4 mb-20 border-b border-white/5 pb-10">
             <div className="flex gap-2">{[1,2,3,4,5].map(s => <Star key={s} className="w-6 h-6 text-yellow-500" fill="currentColor" />)}</div>
             <span className="text-xs md:text-sm font-black text-[#00E57B] tracking-[0.2em] uppercase text-center">Protocolo Secreto</span>
          </div>
          {renderContent()}
        </div>
      </div>
    </div>
  );
}

function SalesPagePreview({ data, copy, cover, adUrl, formatLink, onClose, isLiveMode, showToast }) {
  const currentLink = formatLink(data.checkoutLink || '#');
  const bgImage = adUrl || cover;

  const handleBuyClick = (e) => {
    if (!data.checkoutLink || data.checkoutLink.trim() === '') { 
      e.preventDefault(); 
      if (showToast) showToast("Aviso: O dono do produto ainda não adicionou o link de checkout (Kiwify/Cakto)!", "error"); 
    }
  };

  return (
    <div className={`fixed inset-0 z-[100] bg-[#050505] text-white overflow-y-auto ${isLiveMode ? 'static min-h-screen' : ''} font-sans`}>
      {!isLiveMode && (
        <button onClick={onClose} className="fixed top-6 right-6 z-50 bg-[#111]/90 backdrop-blur-xl px-5 py-3 rounded-full flex items-center gap-2 hover:bg-white hover:text-black font-black text-xs border border-white/10 shadow-[0_0_30px_rgba(0,0,0,0.8)] transition-all"><X className="w-4 h-4" /> Voltar ao Painel</button>
      )}

      <header className="relative min-h-screen flex flex-col items-center justify-center text-center p-6 overflow-hidden bg-[#050505]">
        <div className="absolute inset-0 bg-black/75 z-0"></div>
        <div className="absolute inset-0 bg-cover bg-center opacity-[0.25] blur-[60px] z-0 scale-110" style={{backgroundImage: `url('${bgImage}')`}}></div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-transparent to-[#050505]/90 z-0"></div>
        
        <div className="relative z-10 max-w-5xl mx-auto flex flex-col items-center mt-10">
          <span className="inline-flex items-center gap-2 px-5 py-2 rounded-full border border-[#00E57B]/40 bg-[#00E57B]/10 text-[#00E57B] font-black text-xs tracking-[0.2em] uppercase mb-8 shadow-[0_0_30px_rgba(0,229,123,0.2)]">
             <span className="w-2 h-2 bg-[#00E57B] rounded-full animate-pulse"></span> ACESSO EXCLUSIVO
          </span>
          
          <h1 className="text-4xl sm:text-6xl md:text-[5.5rem] font-black mb-8 leading-[1.05] tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white to-gray-400 drop-shadow-2xl">
            {copy?.headline || `Descobri a forma secreta de dominar ${data.subNiche}`}
          </h1>
          
          <p className="text-lg md:text-2xl text-gray-300 mb-12 max-w-3xl font-light leading-relaxed">
            {copy?.subheadline || "O que a indústria não quer que você saiba. Clique no botão e veja o passo a passo completo."}
          </p>
          
          <a href={currentLink} target="_blank" rel="noopener noreferrer" onClick={handleBuyClick} className="w-full sm:w-auto px-12 py-6 bg-gradient-to-r from-[#00E57B] to-[#00A859] text-black rounded-full font-black text-xl md:text-2xl shadow-[0_0_40px_rgba(0,229,123,0.4)] hover:shadow-[0_0_60px_rgba(0,229,123,0.6)] hover:scale-105 transition-all flex items-center justify-center gap-3 uppercase tracking-wide">
            ADQUIRIR AGORA — {data.currency || 'R$'} {data.price} <ArrowRight className="w-6 h-6" />
          </a>

          <div className="mt-8 flex items-center gap-2 text-gray-400 font-medium text-sm">
            <Shield className="w-5 h-5 text-[#00E57B]"/> Pagamento Seguro. {copy?.guarantee || 'Garantia Incondicional de 7 Dias.'}
          </div>
        </div>
      </header>

      <section className="py-24 md:py-32 bg-[#050505] relative z-10 px-6 border-t border-white/5">
        <div className="absolute inset-0 bg-cover bg-center opacity-[0.05] blur-[100px] z-0" style={{backgroundImage: `url('${bgImage}')`}}></div>
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-20">
            <h2 className="text-3xl md:text-5xl font-black mb-4">O Que Você Vai Descobrir</h2>
            <p className="text-gray-500">A estrutura secreta revelada por dentro.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {(copy?.modules || []).map((mod, i) => (
              <div key={i} className="bg-[rgba(20,20,20,0.6)] backdrop-blur-[24px] border border-white/5 rounded-[2rem] p-8 hover:border-[#00E57B]/40 hover:-translate-y-2 transition-all duration-300 relative overflow-hidden group shadow-[0_20px_40px_rgba(0,0,0,0.4)]">
                <div className="absolute top-0 right-0 w-32 h-32 bg-[#00E57B]/5 rounded-full blur-2xl group-hover:bg-[#00E57B]/20 transition-colors"></div>
                <span className="text-[#00E57B] text-sm font-black uppercase tracking-widest block mb-4">{mod.chapter || `MÓDULO 0${i+1}`}</span>
                <h3 className="text-2xl font-bold mb-4 text-white">{mod.title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{mod.desc}</p>
              </div>
            ))}
          </div>
          
          <div className="mt-24 text-center">
             <a href={currentLink} target="_blank" rel="noopener noreferrer" onClick={handleBuyClick} className="inline-block px-12 py-6 bg-[#0a0a0a] border border-[#00E57B]/30 hover:bg-[#111] text-[#00E57B] hover:text-[#00E57B] rounded-full font-black text-xl transition-all uppercase tracking-widest hover:border-[#00E57B] hover:shadow-[0_0_40px_rgba(0,229,123,0.2)]">
               Quero Ter Acesso ao Método
             </a>
          </div>
        </div>
      </section>
    </div>
  );
}