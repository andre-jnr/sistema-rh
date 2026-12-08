/* Foto de perfil: escolher arquivo, arrastar, colar ou tirar com a câmera; recortar em círculo e enviar.
 * Foto.editar({ temFoto, aoEscolher(blob), aoRemover() }) abre o fluxo completo. */
const Foto = {
  LADO: 400,          // tamanho final (px) da foto gravada
  VIEW: 300,          // tamanho da área de recorte na tela

  editar({ temFoto, aoEscolher, aoRemover, ancora }) {
    const itens = [
      { texto: temFoto ? 'Trocar foto…' : 'Escolher foto…', icone: 'imagem', acao: () => this.escolherArquivo(aoEscolher) },
      this.temCamera() && { texto: 'Tirar foto com a câmera', icone: 'camera', acao: () => this.camera(aoEscolher) },
      temFoto && '-',
      temFoto && { texto: 'Remover foto', icone: 'lixo', perigo: true, acao: aoRemover },
    ];
    if (!temFoto && !this.temCamera()) this.escolherArquivo(aoEscolher);
    else menuPop(ancora, itens);
  },

  temCamera() { return !!navigator.mediaDevices?.getUserMedia; },

  escolherArquivo(aoEscolher) {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = () => { if (inp.files[0]) this.recortar(inp.files[0]).then(b => b && aoEscolher(b)); };
    inp.click();
  },

  async camera(aoEscolher) {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: 'user' } }); }
    catch { toast('Não foi possível acessar a câmera (permissão negada ou sem câmera).', 'erro'); return; }
    const corpo = document.createElement('div');
    corpo.innerHTML = `<video autoplay playsinline style="width:100%;border-radius:10px;background:#000;transform:scaleX(-1)"></video>`;
    const video = $('video', corpo);
    video.srcObject = stream;
    modal({
      titulo: 'Tirar foto', corpo, tam: 'm',
      aoFechar: () => stream.getTracks().forEach(t => t.stop()),
      botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
        texto: 'Capturar', classe: 'btn-primario', icone: 'camera', primario: true,
        acao: async () => {
          const c = document.createElement('canvas');
          c.width = video.videoWidth; c.height = video.videoHeight;
          const ctx = c.getContext('2d');
          ctx.translate(c.width, 0); ctx.scale(-1, 1);       // desfaz o espelho
          ctx.drawImage(video, 0, 0);
          const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92));
          setTimeout(() => this.recortar(blob).then(b => b && aoEscolher(b)), 50);
        },
      }],
    });
  },

  /* Abre o recorte. Devolve um Blob JPEG quadrado, ou null se cancelar. */
  recortar(arquivo) {
    return new Promise(resolve => {
      if (arquivo.type && !arquivo.type.startsWith('image/')) { toast('Escolha um arquivo de imagem.', 'erro'); resolve(null); return; }
      const url = URL.createObjectURL(arquivo);
      const img = new Image();
      img.onerror = () => { toast('Não foi possível abrir esta imagem.', 'erro'); resolve(null); };
      img.onload = () => {
        const V = this.VIEW;
        const min = Math.max(V / img.width, V / img.height);   // escala que cobre o círculo
        let escala = min, x = (V - img.width * min) / 2, y = (V - img.height * min) / 2;
        const corpo = document.createElement('div');
        corpo.innerHTML = `
          <div class="recorte" style="width:${V}px;height:${V}px">
            <canvas width="${V * 2}" height="${V * 2}" style="width:${V}px;height:${V}px"></canvas>
            <div class="recorte-mascara"></div>
          </div>
          <div class="recorte-zoom">${ic('busca')}<input type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom"><span class="mudo pequeno">Arraste para posicionar</span></div>`;
        const cv = $('canvas', corpo), ctx = cv.getContext('2d'), zoom = $('input', corpo);
        const limitar = () => {
          x = Math.min(0, Math.max(V - img.width * escala, x));
          y = Math.min(0, Math.max(V - img.height * escala, y));
        };
        const desenhar = () => {
          limitar();
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.clearRect(0, 0, V, V);
          ctx.drawImage(img, x, y, img.width * escala, img.height * escala);
        };
        const zoomEm = (nova, cx = V / 2, cy = V / 2) => {
          nova = Math.max(min, Math.min(min * 4, nova));
          x = cx - (cx - x) * (nova / escala);
          y = cy - (cy - y) * (nova / escala);
          escala = nova;
          zoom.value = escala / min;
          desenhar();
        };
        zoom.oninput = () => zoomEm(min * Number(zoom.value));
        let arrasto = null;
        cv.addEventListener('pointerdown', e => { arrasto = { px: e.clientX, py: e.clientY, x, y }; cv.setPointerCapture(e.pointerId); });
        cv.addEventListener('pointermove', e => { if (!arrasto) return; x = arrasto.x + e.clientX - arrasto.px; y = arrasto.y + e.clientY - arrasto.py; desenhar(); });
        cv.addEventListener('pointerup', () => { arrasto = null; });
        cv.addEventListener('wheel', e => {
          e.preventDefault();
          const r = cv.getBoundingClientRect();
          zoomEm(escala * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left, e.clientY - r.top);
        }, { passive: false });
        desenhar();
        let resultado = null;
        modal({
          titulo: 'Ajustar foto', sub: 'Use a roda do mouse ou a barra para aproximar.', corpo, tam: 'p',
          aoFechar: () => { URL.revokeObjectURL(url); resolve(resultado); },
          botoes: [{ texto: 'Cancelar', classe: 'btn-fantasma' }, {
            texto: 'Usar foto', classe: 'btn-primario', icone: 'check', primario: true,
            acao: async () => {
              const L = this.LADO, k = L / V;
              const out = document.createElement('canvas');
              out.width = out.height = L;
              const o = out.getContext('2d');
              o.imageSmoothingQuality = 'high';
              o.fillStyle = '#fff'; o.fillRect(0, 0, L, L);
              o.drawImage(img, x * k, y * k, img.width * escala * k, img.height * escala * k);
              resultado = await new Promise(r => out.toBlob(r, 'image/jpeg', .9));
            },
          }],
        });
      };
      img.src = url;
    });
  },

  async enviar(funcionarioId, blob) {
    const fd = new FormData();
    fd.append('foto', blob, 'foto.jpg');
    return api(`/api/funcionarios/${funcionarioId}/foto`, { method: 'POST', body: fd });
  },
};
