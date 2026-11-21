"use client";
import { useWorkspaceState } from "@/lib/client/workspace";
import { trainingRole } from "@/lib/domain/profiles";
import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileJson,
  History,
  MessageSquareText,
  Plus,
  Sparkles,
  Target,
} from "lucide-react";
import { api, downloadJson } from "@/lib/client/api";
import type { CoachSession } from "@/lib/domain/types";
import {
  Badge,
  Button,
  Champion,
  date,
  eligible,
  Empty,
  Field,
  Heading,
  Modal,
  Panel,
  PanelTitle,
  type ViewProps,
} from "./shared";
import { CoachChat } from "./coach-chat";
import { activeTrainingGoals } from "@/lib/domain/evolution";
import { availableSelection } from "@/lib/domain/selection";

export function CoachView(props: ViewProps) {
  const [tab, setTab] = useWorkspaceState("coach.mode", "chat");
  return (
    <>
      <div
        className="coach-chat-view-tabs"
        role="tablist"
        aria-label="Modo de coaching"
      >
        <button
          type="button"
          role="tab"
          id="coach-chat-tab"
          aria-controls="coach-chat-tabpanel"
          aria-selected={tab === "chat"}
          tabIndex={tab === "chat" ? 0 : -1}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
              event.preventDefault();
              setTab("manual");
              document.getElementById("coach-manual-tab")?.focus();
            }
          }}
          onClick={() => setTab("chat")}
        >
          <Sparkles size={15} />
          Coach integrado
        </button>
        <button
          type="button"
          role="tab"
          id="coach-manual-tab"
          aria-controls="coach-manual-tabpanel"
          aria-selected={tab === "manual"}
          tabIndex={tab === "manual" ? 0 : -1}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
              event.preventDefault();
              setTab("chat");
              document.getElementById("coach-chat-tab")?.focus();
            }
          }}
          onClick={() => setTab("manual")}
        >
          <FileJson size={15} />
          Paquetes y sesiones anteriores
        </button>
      </div>
      <div
        role="tabpanel"
        id={tab === "chat" ? "coach-chat-tabpanel" : "coach-manual-tabpanel"}
        aria-labelledby={tab === "chat" ? "coach-chat-tab" : "coach-manual-tab"}
      >
        {tab === "chat" ? (
          <CoachChat {...props} />
        ) : (
          <ManualCoachView {...props} />
        )}
      </div>
    </>
  );
}

function ManualCoachView({
  data,
  reload,
  notify,
  navigate,
  openMatch,
}: ViewProps) {
  const matches = eligible(data.matches, trainingRole(data.context));
  const goals = activeTrainingGoals(data);
  const [storedMatches, setSelectedMatches] = useWorkspaceState(
    "coach.manualMatches",
    matches.slice(0, 5).map((m) => m.match_id),
  );
  const [storedGoals, setSelectedGoals] = useWorkspaceState(
    "coach.manualGoals",
    goals.map((g) => g.id),
  );
  const selectedMatches = availableSelection(
    storedMatches,
    matches.map((match) => match.match_id),
    matches.slice(0, 5).map((match) => match.match_id),
  );
  const selectedGoals = availableSelection(
    storedGoals,
    goals.map((goal) => goal.id),
  );
  const [question, setQuestion] = useWorkspaceState(
    "coach.manualQuestion",
    "¿Qué decisiones debería revisar en estas partidas para avanzar en mis objetivos activos? Señala evidencias favorables y contradictorias y propone un ejercicio concreto.",
  );
  const [packetResult, setPacketResult] = useState<{
    scope: string;
    value: unknown;
  } | null>(null);
  const packetScope = JSON.stringify([
    data.active_profile_id,
    question,
    selectedMatches,
    selectedGoals,
  ]);
  const packet =
    packetResult?.scope === packetScope ? packetResult.value : null;
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showSave, setShowSave] = useState(false);
  const [session, setSession] = useState<CoachSession | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useWorkspaceState(
    "coach.manualTitle",
    `Revisión del ${new Date().toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" })}`,
  );
  const [response, setResponse] = useWorkspaceState("coach.manualResponse", "");
  const [showPacket, setShowPacket] = useState(false);
  function toggle(
    value: string,
    list: string[],
    set: (next: string[]) => void,
  ) {
    set(
      list.includes(value) ? list.filter((x) => x !== value) : [...list, value],
    );
  }
  async function generate() {
    setGenerating(true);
    try {
      const next = await api(
        "/api/coach/packet",
        {
          method: "POST",
          body: JSON.stringify({
            match_ids: selectedMatches,
            goal_ids: selectedGoals,
            question,
          }),
        },
        data.active_profile_id,
      );
      setPacketResult({ scope: packetScope, value: next });
      notify("Paquete preparado con tus objetivos, evidencias y reflexiones.");
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setGenerating(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(packet, null, 2));
      notify("Contexto copiado. Ya puedes pegarlo en tu coach.");
    } catch {
      notify("Tu navegador no permite copiar. Descarga el archivo JSON.", true);
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api(
        "/api/sessions",
        {
          method: "POST",
          body: JSON.stringify({
            title,
            body: response,
            match_ids: selectedMatches,
            goal_ids: selectedGoals,
          }),
        },
        data.active_profile_id,
      );
      await reload();
      setShowSave(false);
      setResponse("");
      notify("Sesión guardada con sus partidas y objetivos de referencia.");
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="CONTINUIDAD ENTRE CADA REVISIÓN"
        title="Trabaja junto a tu coach"
        description="Lleva el contexto correcto a la conversación y trae los aprendizajes de vuelta."
        action={
          <Button variant="secondary" onClick={() => setShowSave(true)}>
            <Plus size={16} />
            Guardar sesión
          </Button>
        }
      />
      <div className="coach-workflow">
        <div className="active">
          <span>01</span>
          <div>
            <strong>Prepara el contexto</strong>
            <small>Objetivos, partidas y preguntas</small>
          </div>
        </div>
        <ArrowRight size={19} />
        <div>
          <span>02</span>
          <div>
            <strong>Habla con tu coach</strong>
            <small>Descarga o copia tu paquete</small>
          </div>
        </div>
        <ArrowRight size={19} />
        <div>
          <span>03</span>
          <div>
            <strong>Actualiza tu práctica</strong>
            <small>Guarda la sesión y ajusta el plan</small>
          </div>
        </div>
      </div>
      <div className="coach-layout">
        <Panel>
          <PanelTitle
            title="Prepara tu próxima revisión"
            subtitle="Una muestra elegida con intención vale más que un historial sin foco."
          />
          <div className="subsection-label">
            1. ¿QUÉ OBJETIVOS QUIERES REVISAR?
          </div>
          {goals.length ? (
            <div className="goal-selector">
              {goals.map((g) => (
                <label
                  key={g.id}
                  className={selectedGoals.includes(g.id) ? "selected" : ""}
                >
                  <input
                    type="checkbox"
                    checked={selectedGoals.includes(g.id)}
                    disabled={
                      !selectedGoals.includes(g.id) &&
                      selectedGoals.length >= 30
                    }
                    onChange={() =>
                      toggle(g.id, selectedGoals, setSelectedGoals)
                    }
                  />
                  <Target size={17} />
                  <span>
                    {g.focus}
                    <small>{g.champion || "Todos los campeones"}</small>
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="muted">
              Todavía no tienes objetivos activos. Puedes preparar una revisión
              exploratoria o{" "}
              <button className="text-link" onClick={() => navigate("plan")}>
                crear un objetivo
              </button>
              .
            </p>
          )}
          <div className="selector-title">
            <span className="subsection-label">2. SELECCIONA LAS PARTIDAS</span>
            <div>
              <button
                className="text-link"
                onClick={() => {
                  setSelectedMatches(
                    matches.slice(0, 5).map((m) => m.match_id),
                  );
                }}
              >
                Últimas 5
              </button>
              <button
                className="text-link"
                onClick={() => {
                  setSelectedMatches(
                    matches.slice(0, 10).map((m) => m.match_id),
                  );
                }}
              >
                Últimas 10
              </button>
              <button
                className="text-link"
                onClick={() => {
                  setSelectedMatches([]);
                }}
              >
                Limpiar
              </button>
            </div>
          </div>
          <div className={`coach-match-selector ${expanded ? "expanded" : ""}`}>
            {matches.map((m) => (
              <label
                key={m.match_id}
                className={
                  selectedMatches.includes(m.match_id) ? "selected" : ""
                }
              >
                <input
                  type="checkbox"
                  checked={selectedMatches.includes(m.match_id)}
                  disabled={
                    !selectedMatches.includes(m.match_id) &&
                    selectedMatches.length >= 30
                  }
                  onChange={() =>
                    toggle(m.match_id, selectedMatches, setSelectedMatches)
                  }
                />
                <Champion name={m.champion} size={31} />
                <strong>
                  {m.champion}
                  <small>{date(m.game_start_timestamp)}</small>
                </strong>
                <span className={m.win ? "mint" : "red"}>
                  {m.win ? "Victoria" : "Derrota"}
                </span>
                <span>
                  {m.kills}/{m.deaths}/{m.assists}
                </span>
              </label>
            ))}
          </div>
          {matches.length > 5 && (
            <button
              className="expand-selector text-link"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Contraer lista" : "Ver todas las partidas"}
              <ChevronDown size={14} />
            </button>
          )}
          <div className="subsection-label">3. TU PREGUNTA AL COACH</div>
          <textarea
            className="coach-question"
            aria-label="Pregunta para el coach"
            rows={4}
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
            }}
            placeholder="¿Qué te gustaría entender mejor?"
            maxLength={5000}
          />
          <div className="coach-generate">
            <span>
              {selectedMatches.length} partidas · {selectedGoals.length}{" "}
              objetivos
            </span>
            <Button
              loading={generating}
              disabled={!data.player || !question.trim()}
              onClick={generate}
            >
              <Sparkles size={16} />
              Preparar contexto
            </Button>
          </div>
        </Panel>
        <div className="coach-side">
          <Panel className="packet-panel">
            <div className="packet-icon">
              <FileJson size={29} />
            </div>
            <h2>
              {packet
                ? "Tu contexto está listo"
                : "Una conversación con memoria"}
            </h2>
            <p>
              {packet
                ? "El paquete reúne el plan, los datos de tus partidas, las reflexiones guardadas y los límites de la evidencia."
                : "Tu coach recibirá los objetivos activos, las partidas seleccionadas, las notas y las conclusiones de las sesiones anteriores."}
            </p>
            {packet ? (
              <>
                <div className="packet-checks">
                  <span>
                    <CheckCircle2 size={15} />
                    Evidencias referenciadas
                  </span>
                  <span>
                    <CheckCircle2 size={15} />
                    Objetivos y notas conservados
                  </span>
                  <span>
                    <CheckCircle2 size={15} />
                    Limitaciones explícitas
                  </span>
                </div>
                <Button
                  onClick={() =>
                    downloadJson("soloq-coach-context.json", packet)
                  }
                >
                  <ArrowDownToLine size={16} />
                  Descargar JSON
                </Button>
                <Button variant="secondary" onClick={copy}>
                  <Copy size={15} />
                  Copiar contexto
                </Button>
                <button
                  className="text-link"
                  onClick={() => setShowPacket(true)}
                >
                  Inspeccionar paquete
                  <ArrowRight size={14} />
                </button>
              </>
            ) : (
              <div className="packet-placeholder">
                <BookOpen size={19} />
                <span>
                  Selecciona tus partidas y prepara el contexto para continuar.
                </span>
              </div>
            )}
            <div className="inline-note">
              <MessageSquareText size={15} />
              <p>
                Usa el paquete con el coach de IA que prefieras. Al terminar,
                pega su respuesta en «Guardar sesión».
              </p>
            </div>
          </Panel>
          <Panel className="coach-principle">
            <Sparkles size={19} />
            <h3>Una buena revisión termina en una acción</h3>
            <p>
              Pide una fortaleza que conservar, una o dos prioridades, un
              ejercicio y un criterio para revisarlo.
            </p>
          </Panel>
        </div>
      </div>
      <Panel>
        <PanelTitle
          title="El hilo de tu progreso"
          subtitle="Sesiones guardadas, con su alcance y sus decisiones."
          action={<Badge>{data.sessions.length} sesiones</Badge>}
        />
        {data.sessions.length ? (
          <div className="session-list">
            {data.sessions
              .slice()
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .map((s) => (
                <button key={s.id} onClick={() => setSession(s)}>
                  <div className="session-icon">
                    <MessageSquareText size={19} />
                  </div>
                  <div>
                    <h3>{s.title}</h3>
                    <p>
                      {s.body.slice(0, 150)}
                      {s.body.length > 150 ? "…" : ""}
                    </p>
                    <span>
                      {date(s.created_at)} <i>·</i> {s.match_ids.length}{" "}
                      partidas <i>·</i> {s.goal_ids.length} objetivos
                    </span>
                  </div>
                  <ArrowRight size={17} />
                </button>
              ))}
          </div>
        ) : (
          <Empty
            icon={<History />}
            title="Empieza la memoria de tu coaching"
            description="Guarda la respuesta de tu coach para que la próxima revisión parta de lo que ya habéis trabajado."
            action={
              <Button variant="secondary" onClick={() => setShowSave(true)}>
                Guardar primera sesión
              </Button>
            }
          />
        )}
      </Panel>
      {showSave && (
        <Modal
          title="Guardar una sesión con tu coach"
          onClose={() => setShowSave(false)}
          wide
        >
          <form onSubmit={save} className="form-stack">
            <Field label="Título de la sesión">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={160}
              />
            </Field>
            <Field
              label="Respuesta o notas de la sesión"
              hint="Se conserva el texto completo y se vincula a las partidas y objetivos seleccionados."
            >
              <textarea
                value={response}
                onChange={(e) => setResponse(e.target.value)}
                rows={14}
                placeholder="Pega aquí la respuesta de tu coach o escribe las conclusiones…"
                required
                maxLength={200000}
              />
            </Field>
            <div className="form-actions">
              <span className="muted">
                {selectedMatches.length} partidas · {selectedGoals.length}{" "}
                objetivos vinculados
              </span>
              <Button type="submit" loading={saving}>
                <Check size={15} />
                Guardar sesión
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {session && (
        <Modal title={session.title} onClose={() => setSession(null)} wide>
          <div className="session-meta">
            {date(session.created_at)} · {session.match_ids.length} partidas ·{" "}
            {session.goal_ids.length} objetivos
          </div>
          <div className="session-body">{session.body}</div>
          <div className="session-match-links">
            {session.match_ids.map((id) => (
              <button
                className="text-link"
                key={id}
                onClick={() => {
                  setSession(null);
                  openMatch(id);
                }}
              >
                {id}
                <ArrowRight size={13} />
              </button>
            ))}
          </div>
          <div className="form-actions">
            <Button
              variant="secondary"
              onClick={() => {
                setSession(null);
                navigate("plan");
              }}
            >
              <Target size={15} />
              Actualizar mi plan
            </Button>
            <Button
              variant="ghost"
              onClick={() => downloadJson(`sesion-${session.id}.json`, session)}
            >
              <ArrowDownToLine size={15} />
              Exportar sesión
            </Button>
          </div>
        </Modal>
      )}
      {showPacket && (
        <Modal
          title="Paquete para tu coach"
          onClose={() => setShowPacket(false)}
          wide
        >
          <pre className="json-inspector">
            {JSON.stringify(packet, null, 2)}
          </pre>
        </Modal>
      )}
    </>
  );
}
