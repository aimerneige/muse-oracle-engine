import { useLayoutEffect, useRef } from "react";
import { useProject } from "../store/ProjectStore.jsx";
import { useLocale } from "../i18n/LocaleProvider.jsx";
import {
  parseJSONBlock,
  normalizeStandardStoryboard,
  longMangaEpisodeContent,
} from "../engine/parsers.js";

export function AutoTextarea(props) {
  const ref = useRef(null);
  const fit = (node) => {
    if (!node || node.offsetParent === null) return;
    node.style.height = "auto";
    node.style.height = Math.max(node.scrollHeight + 2, 0) + "px";
  };

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    fit(node);
    if (typeof ResizeObserver === "undefined") return;
    let lastWidth = node.offsetWidth;
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      if (node.offsetWidth !== lastWidth) {
        lastWidth = node.offsetWidth;
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => fit(node));
      }
    });
    ro.observe(node);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [props.value]);

  return (
    <textarea
      {...props}
      ref={ref}
      onInput={(e) => {
        fit(e.currentTarget);
        props.onInput?.(e);
      }}
    />
  );
}

export default function StoryboardView() {
  const { project, patchProject, job } = useProject();
  const { t } = useLocale();
  let scripts = project.longEpisodes;
  if (project.storyMode === "standard") {
    try {
      scripts = normalizeStandardStoryboard(
        parseJSONBlock(project.rawStoryboard),
      );
    } catch {
      scripts = [];
    }
  }

  const editScene = (episodeNumber, panelIndex, content) => {
    const next = scripts.map((s) =>
      s.episode === episodeNumber
        ? {
            ...s,
            panels: s.panels.map((p, i) =>
              i === panelIndex ? { ...p, content } : p,
            ),
          }
        : s,
    );
    patchProject({
      ...(project.storyMode === "standard"
        ? { rawStoryboard: JSON.stringify({ episodes: next }, null, 2) }
        : { longEpisodes: next }),
      panels: next.map((s, i) => ({
        index: i + 1,
        content: longMangaEpisodeContent(s, project.storyMode === "four"),
        characterIds: s.character_ids || [],
      })),
      imagePrompts: [],
      images: [],
    });
  };

  if (!project.panels.length) return null;

  return (
    <section className="storyboard-view">
      <p className="section-desc storyboard-guide">{t("storyboardGuide")}</p>
      <div className="episode-list">
        {project.panels.map((panel, i) => (
          <details
            className="episode-group"
            key={panel.index}
            open={project.panels.length < 4}
          >
            <summary className="episode-summary">
              <span className="badge badge-accent">
                {t("episode", {
                  n: scripts[i]?.episode || panel.index,
                })}
              </span>
              <span className="episode-title-preview">
                {scripts[i]?.title ||
                  panel.content
                    .replace(/[#*]/g, "")
                    .replace(/\s+/g, " ")
                    .slice(0, 90)}
              </span>
            </summary>
            {scripts[i] ? (
              <div className="panel-strip-grid">
                {scripts[i].panels.map((scene, sceneIndex) => (
                  <details className="scene-row" key={sceneIndex}>
                    <summary>
                      <span className="scene-num">
                        {t("panelIndex", { n: sceneIndex + 1 })}
                      </span>
                      <span className="scene-excerpt">
                        {scene.content
                          .replace(/[#*]/g, "")
                          .replace(/\s+/g, " ")
                          .slice(0, 120)}
                      </span>
                    </summary>
                    <label className="scene-editor">
                      {t("edit")}
                      <AutoTextarea
                        rows={2}
                        value={scene.content}
                        disabled={!!job}
                        onChange={(e) =>
                          editScene(
                            scripts[i].episode,
                            sceneIndex,
                            e.target.value,
                          )
                        }
                      />
                    </label>
                  </details>
                ))}
              </div>
            ) : (
              <label className="scene-editor">
                {t("edit")}
                <AutoTextarea
                  rows={2}
                  value={panel.content}
                  disabled={!!job}
                  onChange={(e) =>
                    patchProject({
                      panels: project.panels.map((p) =>
                        p.index === panel.index
                          ? { ...p, content: e.target.value }
                          : p,
                      ),
                      imagePrompts: [],
                      images: [],
                    })
                  }
                />
              </label>
            )}
          </details>
        ))}
      </div>
    </section>
  );
}
