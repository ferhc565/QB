let preguntas = {};
let colores = {};

let indice = 0;
let aciertos = 0;
let actualMateria = "";
let actualParcial = "";
let respondida = false;

let bgMusic = null;

function playMusic() {
  try {
    if (!bgMusic) bgMusic = document.getElementById("bgMusic");
    if (!bgMusic) return;
    bgMusic.loop = true;
    bgMusic.volume = 0.25;
    const p = bgMusic.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch (e) {}
}

function stopMusic() {
  try {
    if (!bgMusic) bgMusic = document.getElementById("bgMusic");
    if (!bgMusic) return;
    bgMusic.pause();
    bgMusic.currentTime = 0;
  } catch (e) {}
}

// Cargar datos y solo dibujar materias cuando ambos estén listos
let datosListos = { preguntas: false, colores: false };

function intentarCargar() {
  if (datosListos.preguntas && datosListos.colores) {
    cargarMaterias();
  }
}

fetch("preguntas.json?v=13")
  .then(r => r.json())
  .then(d => {
    // Normaliza preguntas importadas (p.ej. casos donde el inciso "A)" viene pegado al enunciado)
    preguntas = normalizarBancoPreguntas(d);
    console.log('[QuizzyBrain] Banco de preguntas normalizado');
    datosListos.preguntas = true;
    intentarCargar();
  });

// Si en el DOCX el enunciado trae algo como: "... A) opción A" lo separamos y lo tratamos como opción.
function normalizarBancoPreguntas(banco) {
  try {
    Object.keys(banco || {}).forEach(materia => {
      const m = banco[materia];
      if (!m || typeof m !== "object") return;

      ["Primer parcial", "Segundo parcial", "Tercer parcial"].forEach(parcial => {
        if (!Array.isArray(m[parcial])) return;
        m[parcial].forEach(item => {
          if (!item || typeof item !== "object") return;
          if (typeof item.pregunta !== "string") return;
          if (!Array.isArray(item.opciones)) item.opciones = [];

          const textoPreg = item.pregunta.replace(/A\s*\)/g, 'A)');
          item.pregunta = textoPreg;
          const idxA = item.pregunta.indexOf("A)");
          // Solo si A) aparece después de algo de texto (para evitar falsos positivos al inicio)
          if (idxA > 0) {
            const posibleEnunciado = item.pregunta.slice(0, idxA).trim();
            const posibleOpcionA = item.pregunta.slice(idxA).trim();

            // Extrae texto después de "A)"
            const mA = posibleOpcionA.match(/^A\)\s*(.+)$/s);
            if (mA && mA[1]) {
              const textoA = (mA[1] || "").trim();

              // Si la opción A no existe ya, la insertamos al inicio
              if (textoA && !item.opciones.includes(textoA)) {
                item.opciones.unshift(textoA);
              }

              // Reemplaza el enunciado sin el "A) ..." pegado
              if (posibleEnunciado) {
                item.pregunta = posibleEnunciado;
              }
            }
          }
        });
      });
    });
  } catch (e) {
    // Si algo falla, regresamos el banco tal cual
    return banco;
  }
  return banco;
}

fetch("colores.json?v=13")
  .then(r => r.json())
  .then(d => {
    colores = d;
    datosListos.colores = true;
    intentarCargar();
  });

function getParcialesDisponibles(materia) {
  const m = preguntas[materia];
  if (!m || typeof m !== "object") return [];
  const parciales = ["Primer parcial", "Segundo parcial", "Tercer parcial"];
  return parciales.filter(p => Array.isArray(m[p]) && m[p].length > 0);
}

function cargarMaterias() {
  const cont = document.querySelector("#category-list");
  cont.innerHTML = "";

  Object.keys(preguntas)
    .filter(materia => materia !== "__orphan__" && typeof preguntas[materia] === "object")
    .filter(materia => getParcialesDisponibles(materia).length > 0)
    .forEach(materia => {
      const btn = document.createElement("button");
      btn.textContent = materia;
      btn.style.background = colores[materia] || "#2563eb";
      btn.onclick = () => abrirParciales(materia);
      cont.appendChild(btn);
    });
}

function abrirParciales(materia) {
  actualMateria = materia;
  actualParcial = "";

  document.querySelector("#category-screen").style.display = "none";
  document.querySelector("#partial-screen").style.display = "block";
  document.querySelector("#quiz-screen").style.display = "none";
  document.querySelector("#result-screen").style.display = "none";

  const title = document.querySelector("#partial-title");
  if (title) title.textContent = materia;

  const list = document.querySelector("#partial-list");
  list.innerHTML = "";

  const parciales = getParcialesDisponibles(materia);
  parciales.forEach(p => {
    const b = document.createElement("button");
    b.textContent = p;
    b.style.background = colores[materia] || "#2563eb";
    b.onclick = () => iniciarQuiz(materia, p);
    list.appendChild(b);
  });
}

function iniciarQuiz(materia, parcial) {
  playMusic();
  actualMateria = materia;
  actualParcial = parcial;
  indice = 0;
  aciertos = 0;

  document.querySelector("#category-screen").style.display = "none";
  document.querySelector("#partial-screen").style.display = "none";
  document.querySelector("#quiz-screen").style.display = "block";
  document.querySelector("#result-screen").style.display = "none";

  mostrarPregunta();
}

function mostrarPregunta() {
  const lista = preguntas[actualMateria][actualParcial];
  const pregunta = lista[indice];

  respondida = false;

  document.querySelector("#quiz-title").textContent = `${actualMateria} · ${actualParcial}`;
  document.querySelector("#question").textContent = pregunta.pregunta;

  const cont = document.querySelector("#options");
  cont.innerHTML = "";

  const feedback = document.querySelector("#feedback");
  if (feedback) {
    feedback.className = "feedback";
    feedback.style.display = "none";
    feedback.innerHTML = "";
  }

  const nextBtn = document.querySelector("#next-btn");
  if (nextBtn) nextBtn.disabled = true;

  pregunta.opciones.forEach(op => {
    const b = document.createElement("button");
    b.className = "opt";
    b.textContent = op;
    b.onclick = () => seleccionar(b, op);
    cont.appendChild(b);
  });

  document.querySelector("#progress").textContent =
    "Pregunta " + (indice + 1) + " de " + lista.length;
}

function seleccionar(btn, op) {
  if (respondida) return;

  const correcta = preguntas[actualMateria][actualParcial][indice].respuesta;

  // Bloquear y marcar
  respondida = true;

  document.querySelectorAll(".opt").forEach(b => {
    b.disabled = true;

    if (b.textContent === correcta) {
      b.classList.add("correct");
    }
  });

  const feedback = document.querySelector("#feedback");
  const nextBtn = document.querySelector("#next-btn");

  if (op === correcta) {
    aciertos++;
    if (feedback) {
      feedback.className = "feedback ok";
      feedback.style.display = "block";
      feedback.textContent = "Correcto ✅";
    }
  } else {
    btn.classList.add("wrong");
    if (feedback) {
      feedback.className = "feedback bad";
      feedback.style.display = "block";
      feedback.innerHTML = `Incorrecto ❌<br>✅ Respuesta correcta: <b>${correcta}</b>`;
    }
  }

  if (nextBtn) nextBtn.disabled = false;
}

function finalizar() {
  stopMusic();
  document.querySelector("#quiz-screen").style.display = "none";

  const total = preguntas[actualMateria][actualParcial].length;
  document.querySelector("#result").textContent =
    "Aciertos: " + aciertos + " de " + total;

  document.querySelector("#result-screen").style.display = "block";
}

document.addEventListener("DOMContentLoaded", () => {
  const nextBtn = document.querySelector("#next-btn");
  if (nextBtn) {
    nextBtn.onclick = () => {
      if (!respondida) {
        alert("Selecciona una opción");
        return;
      }

      indice++;
      if (indice >= preguntas[actualMateria][actualParcial].length) {
        finalizar();
      } else {
        mostrarPregunta();
      }
    };
  }


  const backBtn = document.querySelector("#back-btn");
  if (backBtn) {
    backBtn.onclick = () => {
      stopMusic();
      // Regresa a selección de parciales de la materia actual
      document.querySelector("#result-screen").style.display = "none";
      document.querySelector("#quiz-screen").style.display = "none";
      abrirParciales(actualMateria);
    };
  }

  const partialBack = document.querySelector("#partial-back-btn");
  if (partialBack) {
    partialBack.onclick = () => {
      stopMusic();
      document.querySelector("#partial-screen").style.display = "none";
      document.querySelector("#quiz-screen").style.display = "none";
      document.querySelector("#result-screen").style.display = "none";
      document.querySelector("#category-screen").style.display = "block";
    };
  }
});
