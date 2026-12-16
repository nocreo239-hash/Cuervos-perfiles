// Cosas que usan la página del cliente y el panel.

const Comun = {
  guardar(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} },
  leer(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },

  async datos(mundo) {
    const [layout, web] = await Promise.all([
      fetch(`/${mundo}/layout.json`).then(r => r.json()),
      fetch(`/${mundo}/espacios.json`).then(r => r.json()),
    ]);
    const extra = Object.fromEntries(web.espacios.map(e => [e.id, e]));
    layout.espacios = layout.espacios.map(e => ({ ...e, ...extra[e.id] })).sort((a, b) => a.id - b.id);
    layout.plano = "/" + web.plano;
    return layout;
  },

  /** Un div que muestra el pedazo 'e' de una hoja (url) a 'alto' px de alto. */
  recorte(url, e, tam, alto, maxAncho = 150) {
    alto = Math.min(alto, maxAncho * e.h / e.w);
    const k = alto / e.h, d = document.createElement("div");
    d.className = "recorte";
    d.style.width = Math.round(e.w * k) + "px";
    d.style.height = Math.round(alto) + "px";
    d.style.backgroundImage = `url("${url}")`;
    d.style.backgroundSize = `${tam * k}px ${tam * k}px`;
    d.style.backgroundPosition = `${-e.x * k}px ${-e.y * k}px`;
    return d;
  },

  /** Carga una imagen; null si falla. */
  imagen(src, cors) {
    return new Promise(res => {
      const i = new Image();
      if (cors) i.crossOrigin = "anonymous";
      i.onload = () => res(i); i.onerror = () => res(null);
      i.src = src;
    });
  },

  /** Lo que se ve en un cuadro sin foto: fondo oscuro, marco y el nombre del club. */
  relleno(ctx, e) {
    const g = ctx.createLinearGradient(e.x, e.y, e.x, e.y + e.h);
    g.addColorStop(0, "#1b1016"); g.addColorStop(1, "#0b080a");
    ctx.fillStyle = g; ctx.fillRect(e.x, e.y, e.w, e.h);
    ctx.strokeStyle = "#5a4227"; ctx.lineWidth = 6; ctx.strokeRect(e.x + 18, e.y + 18, e.w - 36, e.h - 36);
    ctx.fillStyle = "#c9a464"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const t = Math.round(Math.min(e.w, e.h) * 0.075);
    ctx.font = `700 ${t}px Cinzel, Georgia, serif`;
    ctx.fillText("LA CORTE", e.x + e.w / 2, e.y + e.h / 2 - t * 0.9);
    ctx.fillText("DE LOS CUERVOS", e.x + e.w / 2, e.y + e.h / 2 + t * 0.5);
  },

  // ---------------------------------------------------------- cartel de la barra
  // Pantalla LED encima de la barra. Su texto va en la franja 'lay.cartel' de una hoja
  // (blanco sobre negro: el mundo lo usa de máscara) y sus colores en lista.txt.

  CARTEL_MAX: 28,
  CARTEL_LETRA: "#ffbf60",   // los colores de siempre de la pantalla
  CARTEL_FONDO: "#5813ff",

  /** Texto tal como sale en la pantalla: mayúsculas, sin espacios de sobra. */
  textoCartel(t) { return String(t || "").replace(/\s+/g, " ").trim().toUpperCase().slice(0, Comun.CARTEL_MAX); },

  /** Pinta la franja del cartel: negro y, si hay texto, "◆ TEXTO ◆" en blanco, centrado y que quepa. */
  cartel(ctx, c, texto) {
    ctx.fillStyle = "#000"; ctx.fillRect(c.x, c.y, c.w, c.h);
    texto = Comun.textoCartel(texto);
    if (!texto) return;
    // margen negro arriba y abajo: de lejos el mundo usa mipmaps y la foto de encima no debe colarse
    const alto = c.h * 0.5, cx = c.x + c.w / 2, cy = c.y + c.h * 0.54;
    let t = alto;
    const fuente = n => `700 ${n}px Cinzel, Georgia, serif`;
    ctx.font = fuente(t);
    const rombo = t * 0.17, hueco = t * 0.55, sobra = 2 * (rombo * 2 + hueco);
    const ancho = ctx.measureText(texto).width;
    if (ancho + sobra > c.w * 0.94) t *= (c.w * 0.94 - sobra) / ancho;
    ctx.font = fuente(t);
    const w = ctx.measureText(texto).width;
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(texto, cx, cy);
    for (const lado of [-1, 1]) {
      const x = cx + lado * (w / 2 + hueco + rombo);
      ctx.beginPath(); ctx.moveTo(x, cy - rombo); ctx.lineTo(x + rombo, cy); ctx.lineTo(x, cy + rombo); ctx.lineTo(x - rombo, cy); ctx.closePath(); ctx.fill();
    }
  },

  /** Hex "#rrggbb" a [r, g, b] de 0 a 1. */
  rgb(hex) { const n = parseInt(String(hex).replace("#", ""), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },

  /**
   * Vista previa de la pantalla: un tramo de la cinta con sus LED, el texto en 'letra' sobre 'fondo'.
   * 'mascara' es la franja del cartel (canvas o imagen) o null para el logo de siempre.
   */
  vistaLed(lienzo, mascara, letra, fondo) {
    const cols = 280, filas = 33;          // 9,8 m x 1,15 m con LED de 3,5 cm (lo que mide un pase del texto)
    const k = lienzo.width / cols;
    lienzo.height = Math.round(filas * k);
    const ctx = lienzo.getContext("2d");
    ctx.fillStyle = "#050305"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    // la máscara a la resolución de los LED: ocupa el 72 % del alto, centrada (igual que el shader)
    const m = document.createElement("canvas"); m.width = cols; m.height = filas;
    const mc = m.getContext("2d");
    mc.fillStyle = "#000"; mc.fillRect(0, 0, cols, filas);
    const banda = filas * 0.72, y0 = (filas - banda) / 2;
    if (mascara) { mc.imageSmoothingQuality = "high"; mc.drawImage(mascara, 0, y0, cols, banda); }
    const px = mc.getImageData(0, 0, cols, filas).data;
    const L = Comun.rgb(letra), F = Comun.rgb(fondo);
    for (let y = 0; y < filas; y++) for (let x = 0; x < cols; x++) {
      const a = px[(y * cols + x) * 4] / 255;
      const v = 0.42 + 0.08 * Math.sin(x * 0.6 * 0.035 * 10);   // el fondo ondula un poco, como en el mapa
      const c = [0, 1, 2].map(i => Math.round(255 * Math.min(1, F[i] * v * (1 - a) + L[i] * a)));
      ctx.fillStyle = `rgb(${c})`;
      ctx.beginPath(); ctx.arc((x + 0.5) * k, (y + 0.5) * k, k * 0.38, 0, Math.PI * 2); ctx.fill();
    }
  },

  /** Canvas a JPEG, bajando la calidad si pesa demasiado. */
  async jpeg(c) {
    for (const q of [0.9, 0.82, 0.74]) {
      const b = await new Promise(r => c.toBlob(r, "image/jpeg", q));
      if (b && b.size < 5.5 * 1024 * 1024) return b;
    }
    throw new Error("Las fotos quedaron demasiado pesadas.");
  },

  el(tag, attrs = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? "" : v);
    }
    for (const h of hijos.flat()) if (h != null) e.append(h.nodeType ? h : document.createTextNode(h));
    return e;
  },

  fecha(iso) {
    if (!iso) return "";
    const d = new Date(iso.length <= 10 ? iso + "T12:00:00" : iso);
    return d.toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" }) +
      (iso.length > 10 ? " " + d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) : "");
  },
};
