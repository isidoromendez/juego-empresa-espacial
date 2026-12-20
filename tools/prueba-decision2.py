import json, subprocess, time, urllib.request, urllib.error
PROYECTO = "light-delay"
miembros = {
  "tomas_operaciones": "Tomás, gerente de operaciones: pedidos de clientes, naves, pilotos, cargas y viajes. Le interesa todo lo que afecte la operación de la flota.",
  "marina_rrhh": "Marina, jefa de recursos humanos: contratación, candidatos, avisos de empleo, sueldos y clima del equipo.",
  "santiago_piloto": "Santiago, piloto: su nave, sus viajes y lo que afecte su seguridad a bordo.",
}
interes_temporal = "Tomás espera: 'cuando la nave LN-CG-0001 quede libre en la Tierra'."
eventos = [
  "Llegó un pedido nuevo de Selene: 300 kg de repuestos a la Luna, paga 39.000 créditos.",
  "La nave LN-CG-0001 aterrizó en la Tierra y quedó libre.",
  "Un candidato a piloto aceptó la entrevista y pide 1.200.000 por mes.",
  "Tormenta solar fuerte prevista en 12 horas; se recomienda no salir al espacio.",
  "El sueldo de Santiago se paga mañana.",
  "Venció el pedido de perforación sin que nadie lo tomara.",
]
from google import genai
cliente = genai.Client(http_options={"api_version": "v1beta"})
MODELO = "gemini-decision-2"
def llamar(texto, preguntas):
    t0 = time.time()
    try:
        r = cliente.decisions.create(model=MODELO, input=texto, questions=preguntas)
        return 200, r, int((time.time() - t0) * 1000)
    except Exception as e:
        return 500, repr(e)[:1500], int((time.time() - t0) * 1000)
# 1) smoke test
s, b, ms = llamar("Order 8821: Left earcup audio cuts out.", {"is_hardware_defect": {"type": "noul", "instructions": "Does the message report a physical hardware defect?"}})
print("SMOKE", s, ms, "ms", str(b)[:1500])
if s != 200:
    raise SystemExit(0)
preg = {k: {"type": "noul", "instructions": f"¿Este evento le importa a este miembro del equipo? Miembro: {v}"} for k, v in miembros.items()}
preg["interes_temporal_de_tomas"] = {"type": "noul", "instructions": f"¿Este evento cumple lo que espera el miembro? {interes_temporal}"}
for e in eventos:
    s, b, ms = llamar(e, preg)
    if s == 200:
        r = {k: round(float(v.noul), 2) for k, v in b.answers.items()}
        print("EVENTO:", e, "\n  ", ms, "ms", json.dumps(r, ensure_ascii=False), str(b.usage)[:200])
    else:
        print("EVENTO:", e, s, b)
