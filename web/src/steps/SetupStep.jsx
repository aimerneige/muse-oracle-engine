import { useState } from "react";
import { useLocale } from "../i18n/LocaleProvider.jsx";
import { useProject } from "../store/ProjectStore.jsx";
import { clearedStoryboard } from "../store/actions.js";
import { setupReady, configured } from "../store/selectors.js";
import CharacterPicker from "../components/CharacterPicker.jsx";
import {
  SparklesIcon,
  BookOpenIcon,
  LayoutGridIcon,
  WandIcon,
  CheckIcon,
  CloseIcon,
} from "../components/Icons.jsx";

const STYLE_PALETTES = {
  anime_3d_engine: ["#4f46e5", "#38bdf8", "#f472b6"],
  chibi_figure: ["#fb7185", "#fbbf24", "#60a5fa"],
  crayon_doodle: ["#ef4444", "#f59e0b", "#22c55e"],
  figma_figure: ["#6366f1", "#94a3b8", "#f8fafc"],
  papercraft_cutout: ["#d97706", "#fde68a", "#78716c"],
  pixel_art: ["#10b981", "#8b5cf6", "#f43f5e"],
  plush_photography: ["#f9a8d4", "#fed7aa", "#c4b5fd"],
  retro_pop_comic: ["#e11d48", "#facc15", "#0284c7"],
  watercolor: ["#93c5fd", "#fbcfe8", "#bbf7d0"],
};

const MODE_ICONS = {
  standard: WandIcon,
  long: BookOpenIcon,
  four: LayoutGridIcon,
};

export default function SetupStep({
  data,
  onEdit,
  onImport,
  onExport,
  onConfirm,
  onSettings,
}) {
  const { project, settings, patchProject } = useProject();
  const { t, name, description } = useLocale();
  const [guideDismissed, setGuideDismissed] = useState(
    () => localStorage.getItem("lovelive-engine-web-guide-dismissed") === "1",
  );
  const anyApiReady =
    configured(settings, "llm") || configured(settings, "image");

  const dismissGuide = () => {
    setGuideDismissed(true);
    try {
      localStorage.setItem("lovelive-engine-web-guide-dismissed", "1");
    } catch {
      // ignore storage errors
    }
  };

  const mode = (storyMode) => {
    if (storyMode === project.storyMode) return;
    const change = () =>
      patchProject({
        ...clearedStoryboard,
        storyMode,
        longBatchStoryboardEnabled: storyMode === "long",
        longOutline: null,
        rawLongOutline: "",
        longOutlinePrompt: "",
        rawStoryboard: "",
        storyboardPrompt: "",
        selectedFourPanelStories: [],
      });
    if (project.panels.length || project.longOutline)
      onConfirm(t("resetMode"), change);
    else change();
  };

  const applyIdea = (exampleKey) => {
    const change = () => patchProject({ plotHint: t(exampleKey) });
    if (project.plotHint.trim()) onConfirm(t("overwrite"), change);
    else change();
  };

  const hasIdea = !!project.plotHint.trim();
  const hasChars = project.characterIds.length > 0;
  const lengthValid =
    project.storyMode !== "long" ||
    !project.storyLengthEnabled ||
    (Number.isInteger(project.storyLength) && project.storyLength >= 2);
  const ready = setupReady(project);

  const jumpTo = (selector) => {
    const el = document.querySelector(selector);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (el.focus) el.focus({ preventScroll: true });
  };

  return (
    <div className="setup-step">
      {!guideDismissed && (
        <aside className="guide-banner" aria-label={t("guideTitle")}>
          <div className="guide-icon" aria-hidden="true">
            <SparklesIcon width={18} height={18} />
          </div>
          <div className="guide-content">
            <strong>{t("guideTitle")}</strong>
            <p>{t("guideBody")}</p>
          </div>
          <div className="guide-actions">
            {!anyApiReady && onSettings && (
              <button
                type="button"
                className="btn-subtle"
                onClick={onSettings}
              >
                {t("guideSetupApi")}
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label={t("guideDismiss")}
              onClick={dismissGuide}
            >
              <CloseIcon width={16} height={16} />
            </button>
          </div>
        </aside>
      )}

      <div className={"readiness-bar" + (ready ? " is-ready" : "")}>
        <button
          type="button"
          className={"readiness-pill" + (hasIdea ? " is-done" : "")}
          onClick={() => jumpTo("#plotHint")}
        >
          <span className="pill-check" aria-hidden="true">
            {hasIdea ? <CheckIcon width={12} height={12} /> : "1"}
          </span>
          {t("checklistIdea")}
        </button>
        <button
          type="button"
          className={"readiness-pill" + (hasChars ? " is-done" : "")}
          onClick={() => jumpTo("#section-characters")}
        >
          <span className="pill-check" aria-hidden="true">
            {hasChars ? <CheckIcon width={12} height={12} /> : "2"}
          </span>
          {t("checklistCharacters")}
        </button>
        {project.storyMode === "long" && project.storyLengthEnabled && (
          <button
            type="button"
            className={"readiness-pill" + (lengthValid ? " is-done" : "")}
            onClick={() => jumpTo("#section-length")}
          >
            <span className="pill-check" aria-hidden="true">
              {lengthValid ? <CheckIcon width={12} height={12} /> : "3"}
            </span>
            {t("checklistLength")}
          </button>
        )}
        {ready && (
          <span className="readiness-status">
            <CheckIcon width={14} height={14} /> {t("readyToStart")}
          </span>
        )}
      </div>

      <section className="card-section">
        <div className="section-head">
          <div>
            <h2>{t("modeSection")}</h2>
            <p className="section-desc">{t("modeHint")}</p>
          </div>
        </div>
        <div className="mode-grid" role="radiogroup" aria-label={t("setup")}>
          {["standard", "long", "four"].map((m) => {
            const Icon = MODE_ICONS[m];
            const selected = project.storyMode === m;
            return (
              <button
                key={m}
                type="button"
                className="mode-card"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onKeyDown={(e) => {
                  const modes = ["standard", "long", "four"];
                  if (
                    ![
                      "ArrowRight",
                      "ArrowDown",
                      "ArrowLeft",
                      "ArrowUp",
                      "Home",
                      "End",
                    ].includes(e.key)
                  )
                    return;
                  e.preventDefault();
                  const i =
                    e.key === "Home"
                      ? 0
                      : e.key === "End"
                        ? 2
                        : (modes.indexOf(m) +
                            (["ArrowRight", "ArrowDown"].includes(e.key)
                              ? 1
                              : 2)) %
                          3;
                  mode(modes[i]);
                  e.currentTarget.parentElement.children[i].focus();
                }}
                onClick={() => mode(m)}
              >
                <div className="mode-card-top">
                  <span className="mode-icon" aria-hidden="true">
                    <Icon width={18} height={18} />
                  </span>
                  {selected && (
                    <span className="mode-check" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </div>
                <strong>{t(m)}</strong>
                <small>{t(m + "Desc")}</small>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card-section" id="section-idea">
        <div className="section-head">
          <div>
            <h2>{t("idea")}</h2>
            <p className="section-desc">{t("ideaDesc")}</p>
          </div>
        </div>
        <textarea
          id="plotHint"
          aria-label={t("idea")}
          rows={3}
          placeholder={t("ideaHint")}
          value={project.plotHint}
          onChange={(e) => patchProject({ plotHint: e.target.value })}
        />
        <div className="inspiration-row">
          <button
            type="button"
            className="chip-btn"
            onClick={() => applyIdea("ideaExample")}
          >
            <SparklesIcon width={13} height={13} />
            {t("inspiration")}
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => applyIdea("ideaExample2")}
          >
            {t("inspiration2")}
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => applyIdea("ideaExample3")}
          >
            {t("inspiration3")}
          </button>
        </div>
      </section>

      {project.storyMode === "long" && (
        <section className="card-section" id="section-length">
          <div className="length-options">
            <label className="check">
              <input
                type="radio"
                name="lengthMode"
                checked={!project.storyLengthEnabled}
                onChange={() => patchProject({ storyLengthEnabled: false })}
              />
              <span>{t("autoLength")}</span>
            </label>
            <label className="check">
              <input
                type="radio"
                name="lengthMode"
                checked={project.storyLengthEnabled}
                onChange={() =>
                  patchProject({
                    storyLengthEnabled: true,
                    storyLength: project.storyLength || 4,
                  })
                }
              />
              <span>{t("fixedLength")}</span>
            </label>
          </div>
          {project.storyLengthEnabled && (
            <div className="length-input-row">
              <label className="inline-field">
                <span>{t("episodes")}</span>
                <input
                  type="number"
                  min={2}
                  step={1}
                  value={project.storyLength}
                  onChange={(e) =>
                    patchProject({ storyLength: Number(e.target.value) })
                  }
                />
              </label>
              <span className="length-summary">
                = {project.storyLength * 4} {t("totalPanels")}
              </span>
            </div>
          )}
        </section>
      )}

      <CharacterPicker data={data} onEdit={onEdit} />

      <section className="card-section">
        <div className="section-head">
          <div>
            <h2>{t("style")}</h2>
            <p className="section-desc">{t("styleHint")}</p>
          </div>
        </div>
        <div className="style-grid">
          {data.styles.map((style) => {
            const selected = project.style === style.id;
            const colors = STYLE_PALETTES[style.id] || [
              "#6366f1",
              "#94a3b8",
              "#e2e8f0",
            ];
            return (
              <button
                key={style.id}
                type="button"
                className={"style-card" + (selected ? " is-selected" : "")}
                aria-pressed={selected}
                onClick={() =>
                  patchProject({
                    style: style.id,
                    imagePrompts: [],
                    images: [],
                  })
                }
              >
                <div className="style-card-top">
                  <span className="swatch-dots" aria-hidden="true">
                    {colors.map((c, idx) => (
                      <span
                        key={idx}
                        className="swatch-dot"
                        style={{ background: c }}
                      />
                    ))}
                  </span>
                  {selected && (
                    <span className="style-check" aria-hidden="true">
                      <CheckIcon width={14} height={14} />
                    </span>
                  )}
                </div>
                <strong>{name(style)}</strong>
                <small>{description(style)}</small>
              </button>
            );
          })}
        </div>
      </section>

      <div className="secondary-drawers">
        <details className="drawer-card">
          <summary>{t("manageCharacters")}</summary>
          <div className="drawer-body">
            <div className="toolbar">
              <button type="button" onClick={() => onEdit(null)}>
                {t("add")}
              </button>
              <label className="file-label">
                {t("importCharacters")}
                <input type="file" accept=".json" onChange={onImport} />
              </label>
              <button type="button" onClick={onExport}>
                {t("exportCharacters")}
              </button>
            </div>
            <p className="muted-note">{t("backup")}</p>
          </div>
        </details>

        <details className="drawer-card">
          <summary>{t("advanced")}</summary>
          <div className="drawer-body advanced-grid">
            <label>
              {t("language")}
              <input
                value={project.language}
                onChange={(e) => patchProject({ language: e.target.value })}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={!!project.pageNumber}
                onChange={(e) =>
                  patchProject({
                    pageNumber: e.target.checked,
                    imagePrompts: [],
                  })
                }
              />
              <span>{t("pageNumber")}</span>
            </label>
          </div>
        </details>
      </div>
    </div>
  );
}
