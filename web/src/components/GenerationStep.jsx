import { useEffect, useState } from "react";
import { useProject } from "../store/ProjectStore.jsx";
import { useLocale } from "../i18n/LocaleProvider.jsx";
import {
  generationPrompt,
  parseResult,
  promptPatch,
} from "../store/actions.js";
import { configured } from "../store/selectors.js";
import { readJSON, writeJSON } from "../engine/storage.js";
import {
  CheckIcon,
  CopyIcon,
  ClipboardPasteIcon,
  SparklesIcon,
  RefreshIcon,
} from "./Icons.jsx";

export default function GenerationStep({
  stage,
  episode,
  data,
  onSettings,
  onCopy,
  onGenerate,
}) {
  const store = useProject();
  const { project, settings, job, ui, update, get } = store;
  const { t } = useLocale();
  const key = stage + ":" + (episode || "");
  const raw =
    stage === "outline"
      ? project.rawLongOutline
      : project.storyMode === "standard"
        ? project.rawStoryboard
        : project.storyMode === "long"
          ? project.rawLongBatchStoryboard
          : project.longEpisodeRaws.find((e) => e.episode === episode)?.raw ||
            "";
  const ready = configured(settings, "llm");
  const [mode, setMode] = useState(() =>
    ready ? readJSON("lovelive-engine-web-generation-mode", "ai") : "manual",
  );
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [overwrite, setOverwrite] = useState(false);
  const [revision, setRevision] = useState(0);
  const [copiedJustNow, setCopiedJustNow] = useState(false);

  const count =
    stage === "outline"
      ? (project.longOutline?.episodes.length || 0) * 4
      : project.storyMode === "four"
        ? project.longEpisodes.find((e) => e.episode === episode)?.panels
            .length || 0
        : project.panels.length * 4;
  const parsed =
    (success || (!!raw && count > 0)) &&
    !error &&
    !ui.parseErrors?.[key] &&
    !ui.error &&
    !job;

  useEffect(() => {
    if (parsed) setExpanded(false);
  }, [raw, job]);

  const prompt = generationPrompt(
    data,
    project,
    store.characterSettings,
    stage,
    episode,
  );

  useEffect(() => {
    store.patchProject(promptPatch(get().project, stage, episode, prompt));
  }, [prompt]);

  useEffect(() => {
    update({
      ui: {
        ...get().ui,
        generationModes: { ...get().ui.generationModes, [key]: mode },
      },
    });
  }, [mode]);

  const changeRaw = (value) => {
    const p = get().project;
    store.patchProject(
      stage === "outline"
        ? { rawLongOutline: value }
        : p.storyMode === "standard"
          ? { rawStoryboard: value }
          : p.storyMode === "long"
            ? { rawLongBatchStoryboard: value }
            : {
                longEpisodeRaws: [
                  ...p.longEpisodeRaws.filter((e) => e.episode !== episode),
                  { episode, raw: value },
                ],
              },
    );
    update({
      ui: {
        ...get().ui,
        parseErrors: { ...get().ui.parseErrors, [key]: t("finishParse") },
      },
    });
    setSuccess(false);
    setRevision((r) => r + 1);
  };

  useEffect(() => {
    if (!revision || job) return;
    const timer = setTimeout(() => {
      if (!raw.trim()) {
        setError("");
        setSuccess(false);
        return;
      }
      try {
        update({
          project: parseResult(get().project, stage, raw, episode),
          ui: {
            ...get().ui,
            error: "",
            parseErrors: { ...get().ui.parseErrors, [key]: "" },
          },
        });
        setSuccess(true);
        setExpanded(false);
        setError("");
      } catch (e) {
        setError(e.message);
        update({
          ui: {
            ...get().ui,
            parseErrors: { ...get().ui.parseErrors, [key]: e.message },
          },
        });
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [raw, revision, job]);

  const generate = () => {
    if (raw && !overwrite) {
      setOverwrite(true);
      return;
    }
    setOverwrite(false);
    onGenerate(stage, episode, undefined, true);
  };

  const handleCopy = async () => {
    await onCopy(prompt);
    setCopiedJustNow(true);
    setTimeout(() => setCopiedJustNow(false), 2000);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) changeRaw(text);
    } catch {
      // ignore if browser blocks clipboard read
    }
  };

  return (
    <section className="generation-block" data-generation={key}>
      {parsed && !expanded ? (
        <div className="generation-summary">
          <div className="summary-badge">
            <span className="success" aria-live="polite">
              ✓ {t("parsed")} · {count} {t("panelUnit")}
            </span>
            {episode ? (
              <span className="badge badge-muted">
                {t("episode", { n: episode })}
              </span>
            ) : null}
          </div>
          <div className="summary-actions">
            <button
              type="button"
              className="btn-subtle"
              onClick={() => {
                setExpanded(true);
                setMode("manual");
              }}
            >
              {t("reopenRaw")}
            </button>
            <button
              type="button"
              className="btn-subtle"
              onClick={() => {
                setExpanded(true);
                setMode(ready ? "ai" : "manual");
              }}
            >
              <RefreshIcon width={14} height={14} />
              {t("regenerate")}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="gen-header">
            {episode ? (
              <span className="badge badge-accent">
                {t("episode", { n: episode })}
              </span>
            ) : null}
            <div className="segmented" aria-label={t("generate")}>
              <button
                type="button"
                aria-pressed={mode === "manual"}
                onClick={() => {
                  setMode("manual");
                  writeJSON("lovelive-engine-web-generation-mode", "manual");
                }}
              >
                <span>{t("manual")}</span>
                <span className="seg-tag">{t("manualModeTag")}</span>
              </button>
              <button
                type="button"
                aria-pressed={mode === "ai"}
                onClick={() => {
                  if (!ready) {
                    onSettings();
                    return;
                  }
                  setMode("ai");
                  writeJSON("lovelive-engine-web-generation-mode", "ai");
                }}
              >
                <SparklesIcon width={14} height={14} />
                <span>
                  {t("ai")}
                  {!ready && " · " + t("notConfigured")}
                </span>
              </button>
            </div>
          </div>

          {mode === "manual" ? (
            <div className="manual-steps">
              <div className="manual-step-card">
                <div className="step-badge">{t("step1Label")}</div>
                <div className="manual-step-body">
                  <p className="step-help">{t("step1ManualDesc")}</p>
                  <div className="toolbar">
                    <button
                      type="button"
                      className="btn-accent-soft"
                      disabled={!!job}
                      onClick={handleCopy}
                    >
                      {copiedJustNow ? (
                        <CheckIcon width={15} height={15} />
                      ) : (
                        <CopyIcon width={15} height={15} />
                      )}
                      {t("copy")}
                    </button>
                  </div>
                  <details className="prompt-preview">
                    <summary>{t("preview")}</summary>
                    <textarea
                      readOnly
                      rows={6}
                      aria-label={t("preview")}
                      value={prompt}
                    />
                  </details>
                </div>
              </div>

              <div className="manual-step-card">
                <div className="step-badge">{t("step2Label")}</div>
                <div className="manual-step-body">
                  <p className="step-help">{t("step2ManualDesc")}</p>
                  <div className="paste-header">
                    <label htmlFor={`paste-${key}`} className="paste-label">
                      {t("paste")}
                      {episode ? " · " + t("episode", { n: episode }) : ""}
                    </label>
                    <button
                      type="button"
                      className="btn-text"
                      disabled={!!job}
                      onClick={handlePasteFromClipboard}
                    >
                      <ClipboardPasteIcon width={14} height={14} />
                      {t("pasteClipboard")}
                    </button>
                  </div>
                  <textarea
                    id={`paste-${key}`}
                    rows={6}
                    placeholder={t("pastePlaceholder")}
                    value={raw}
                    onChange={(e) => changeRaw(e.target.value)}
                    disabled={!!job}
                    spellCheck="false"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="ai-panel">
              <p className="step-help">
                {ready
                  ? t("aiReadyHint", { model: settings.llmModel || "LLM" })
                  : t("aiNotConfiguredHint")}
              </p>
              <div className="toolbar">
                <button
                  type="button"
                  className="primary"
                  disabled={!!job || !ready}
                  onClick={generate}
                >
                  <SparklesIcon width={15} height={15} />
                  {t(error ? "retry" : "generate")}
                </button>
              </div>
              {(overwrite || ui.overwriteRequest === key) && (
                <div className="inline-confirm">
                  <span>{t("overwrite")}</span>
                  <div className="toolbar">
                    <button
                      type="button"
                      className="primary"
                      onClick={() => {
                        setOverwrite(false);
                        onGenerate(stage, episode, undefined, true);
                      }}
                    >
                      {t("confirm")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOverwrite(false);
                        update({ ui: { ...get().ui, overwriteRequest: "" } });
                      }}
                    >
                      {t("cancel")}
                    </button>
                  </div>
                </div>
              )}
              <details open={!!job} className="prompt-preview">
                <summary>{t("raw")}</summary>
                <pre>{ui.streams?.[key] ?? raw}</pre>
              </details>
            </div>
          )}

          {(error || ui.error || success) && (
            <div
              aria-live="polite"
              className={
                "status-callout " + (error || ui.error ? "error" : "success")
              }
            >
              {error
                ? t("parseError") + ": " + error
                : ui.error || (success ? "✓ " + t("parsed") : "")}
            </div>
          )}
        </>
      )}
    </section>
  );
}
