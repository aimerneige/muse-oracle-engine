import { useState } from "react";
import { useLocale } from "../i18n/LocaleProvider.jsx";
import { useProject } from "../store/ProjectStore.jsx";
import { upsertCharacterSettings } from "../engine/characters.js";
import { CheckIcon, EditIcon, PlusIcon, SearchIcon, CloseIcon } from "./Icons.jsx";

const hairColors = [
  ["粉", "pink", "#f2b8cc"],
  ["红", "red", "#e29a95"],
  ["蓝", "blue", "#9ec0e0"],
  ["紫", "purple", "#bfa8d9"],
  ["金", "blond", "#ead894"],
  ["橙", "orange", "#efb989"],
  ["棕", "brown", "#cbb49e"],
  ["黑", "black", "#a6b1b8"],
  ["银", "silver", "#cdd4d9"],
  ["绿", "green", "#a5d4b4"],
];

const hairColor = (character) =>
  hairColors.find(
    ([zh, en]) =>
      character.appearance.hair_color.includes(zh) ||
      character.appearance.hair_color.toLowerCase().includes(en),
  )?.[2] || "#d8d5cc";

export default function CharacterPicker({ data, onEdit }) {
  const { project, characterSettings, patchProject, job } = useProject();
  const { t, name } = useLocale();
  const [series, setSeries] = useState("");
  const [query, setQuery] = useState("");
  const all = upsertCharacterSettings(data.characters, characterSettings);
  const seriesIds = [...new Set(all.map((c) => c.series))];

  const toggle = (id) =>
    patchProject({
      characterIds: project.characterIds.includes(id)
        ? project.characterIds.filter((i) => i !== id)
        : [...project.characterIds, id],
    });

  const filtered = all.filter(
    (c) =>
      (!series || c.series === series) &&
      [c.name, c.name_en, c.id]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );

  return (
    <section className="card-section" id="section-characters">
      <div className="section-head">
        <div>
          <h2>{t("characters")}</h2>
          <p className="section-desc">{t("charactersHint")}</p>
        </div>
        {project.characterIds.length > 0 && (
          <button
            type="button"
            className="btn-text"
            disabled={!!job}
            onClick={() => patchProject({ characterIds: [] })}
          >
            {t("clearSelection")}
          </button>
        )}
      </div>

      <div className="selected-tray" aria-label={t("selected")}>
        <strong className="tray-label">
          {t("selected")} · {project.characterIds.length}
        </strong>
        {project.characterIds.length === 0 ? (
          <span className="tray-empty">{t("missingCharacters")}</span>
        ) : (
          project.characterIds.map((id) => {
            const char = all.find((c) => c.series + "/" + c.id === id);
            return (
              <button
                key={id}
                type="button"
                className="selected-chip"
                disabled={!!job}
                onClick={() => toggle(id)}
              >
                <span
                  className="chip-dot"
                  style={{ background: char ? hairColor(char) : "#ccc" }}
                  aria-hidden="true"
                />
                <span>{name(char || { id })}</span>
                <CloseIcon width={12} height={12} />
              </button>
            );
          })
        )}
      </div>

      <div className="picker-controls">
        <div className="series-pills" role="group" aria-label={t("allSeries")}>
          <button
            type="button"
            className={"pill-btn" + (series === "" ? " is-active" : "")}
            aria-pressed={series === ""}
            onClick={() => setSeries("")}
          >
            {t("allSeries")}
          </button>
          {seriesIds.map((id) => (
            <button
              key={id}
              type="button"
              className={"pill-btn" + (series === id ? " is-active" : "")}
              aria-pressed={series === id}
              onClick={() => setSeries(id)}
            >
              {name(data.series.find((s) => s.id === id) || { id })}
            </button>
          ))}
        </div>

        <div className="search-field">
          <SearchIcon width={15} height={15} className="search-icon" />
          <input
            type="search"
            aria-label={t("search")}
            placeholder={t("search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              aria-label={t("clear")}
              onClick={() => setQuery("")}
            >
              <CloseIcon width={14} height={14} />
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">{t("noCharacters")}</div>
      ) : (
        <div className="character-grid">
          {filtered.map((c) => {
            const id = c.series + "/" + c.id;
            const selected = project.characterIds.includes(id);
            return (
              <div key={id} className="character-entry">
                <button
                  type="button"
                  className={"character-card" + (selected ? " is-selected" : "")}
                  aria-pressed={selected}
                  disabled={!!job}
                  onClick={() => toggle(id)}
                >
                  <span
                    className="avatar"
                    style={{ background: hairColor(c) }}
                    aria-hidden="true"
                  >
                    {name(c).slice(0, 1)}
                  </span>
                  <span className="character-info">
                    <strong>{name(c)}</strong>
                    <small>
                      {name(
                        data.series.find((s) => s.id === c.series) || {
                          id: c.series,
                        },
                      )}
                    </small>
                  </span>
                  <span
                    className={"select-indicator" + (selected ? " is-selected" : "")}
                    aria-hidden="true"
                  >
                    {selected ? (
                      <CheckIcon width={13} height={13} />
                    ) : (
                      <PlusIcon width={13} height={13} />
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  className="edit-character"
                  onClick={() => onEdit(c)}
                  aria-label={t("edit") + " " + name(c)}
                >
                  <EditIcon width={13} height={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
