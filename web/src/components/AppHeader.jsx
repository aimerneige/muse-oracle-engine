import { useEffect, useRef } from "react";
import { useLocale } from "../i18n/LocaleProvider.jsx";
import { newProject, persistableProject } from "../engine/storage.js";
import { downloadJSON } from "../engine/exporters.js";
import { configured } from "../store/selectors.js";
import {
  SparklesIcon,
  SettingsIcon,
  MoreIcon,
} from "./Icons.jsx";

export default function AppHeader({
  store,
  confirm,
  setDialog,
  error,
  restore,
  theme,
  setTheme,
  setToast,
}) {
  const { project, settings, patchProject, job, update } = store;
  const { t, locale, setLocale } = useLocale();
  const menuRef = useRef(null);
  const anyApiReady =
    configured(settings, "llm") || configured(settings, "image");

  useEffect(() => {
    const onPointerDown = (e) => {
      if (menuRef.current?.open && !menuRef.current.contains(e.target)) {
        menuRef.current.open = false;
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape" && menuRef.current?.open) {
        menuRef.current.open = false;
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const closeMenu = () => {
    if (menuRef.current) menuRef.current.open = false;
  };

  return (
    <header className="app-header">
      <div className="brand-group">
        <span className="brand-mark" aria-hidden="true">
          <SparklesIcon width={17} height={17} />
        </span>
        <strong className="brand">{t("brand")}</strong>
      </div>

      <div className="project-meta">
        <input
          className="project-name-input"
          aria-label={t("projectName")}
          placeholder={t("untitled")}
          value={project.name || ""}
          disabled={!!job}
          onChange={(e) => patchProject({ name: e.target.value })}
        />
        <small
          role="status"
          className={
            "save-pill " +
            (store.saveError ? "is-error" : store.saved ? "is-saved" : "is-saving")
          }
        >
          {t(store.saveError ? "saveFailed" : store.saved ? "saved" : "saving")}
        </small>
      </div>

      <div className="header-actions">
        <button
          className="btn-ghost settings-btn"
          aria-label={t("settings")}
          disabled={!!job}
          onClick={() => setDialog({ type: "settings" })}
        >
          <span
            className={"status-dot " + (anyApiReady ? "is-ready" : "")}
            aria-hidden="true"
          />
          <SettingsIcon width={16} height={16} />
          <span className="settings-label">{t("settings")}</span>
        </button>

        <details className="more-menu" ref={menuRef}>
          <summary aria-label={t("more")}>
            <MoreIcon width={18} height={18} />
          </summary>
          <div className="menu-content">
            <div className="menu-section">
              <button
                className="menu-item"
                disabled={!!job}
                onClick={() => {
                  closeMenu();
                  confirm(t("newConfirm"), () => {
                    store.snapshot();
                    update({ project: newProject(), ui: { step: "setup" } });
                  });
                }}
              >
                {t("newProject")}
              </button>
              <button
                className="menu-item"
                disabled={!!job}
                onClick={() => {
                  closeMenu();
                  try {
                    store.snapshot();
                    setToast(t("saved"));
                  } catch (e) {
                    error(e);
                  }
                }}
              >
                {t("snapshot")}
              </button>
              {["history", "logs"].map((type) => (
                <button
                  key={type}
                  className="menu-item"
                  disabled={!!job}
                  onClick={() => {
                    closeMenu();
                    setDialog({ type });
                  }}
                >
                  {t(type)}
                </button>
              ))}
            </div>

            <div className="menu-divider" />

            <div className="menu-section">
              <label className="file-label menu-file">
                <span>{t("importProject")}</span>
                <input
                  type="file"
                  accept=".json"
                  disabled={!!job}
                  onChange={async (e) => {
                    const file = e.target.files[0];
                    e.target.value = "";
                    if (!file) return;
                    closeMenu();
                    try {
                      const p = JSON.parse(await file.text());
                      if (
                        !p.id ||
                        !Array.isArray(p.characterIds) ||
                        !Array.isArray(p.panels)
                      )
                        throw new Error(t("invalidProject"));
                      confirm(t("overwrite"), () => restore(p));
                    } catch (e) {
                      error(e);
                    }
                  }}
                />
              </label>
              <button
                className="menu-item"
                onClick={() => {
                  closeMenu();
                  downloadJSON(
                    persistableProject(project),
                    "lovelive-engine-project-" + project.id + ".json",
                  );
                }}
              >
                {t("json")}
              </button>
            </div>

            <div className="menu-divider" />

            <div className="menu-prefs">
              <label>
                {t("locale")}
                <select
                  aria-label={t("locale")}
                  value={locale}
                  onChange={(e) => setLocale(e.target.value)}
                >
                  <option value="zh-CN">简体中文</option>
                  <option value="en-US">English</option>
                </select>
              </label>
              <label>
                {t("theme")}
                <select
                  aria-label={t("theme")}
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                >
                  {["system", "light", "dark"].map((mode) => (
                    <option key={mode} value={mode}>
                      {t(mode)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="menu-divider" />

            <a
              className="menu-link"
              href="https://github.com/aimerneige/muse-oracle-engine"
              target="_blank"
              rel="noreferrer"
            >
              {t("repository")} ↗
            </a>
          </div>
        </details>
      </div>
    </header>
  );
}
