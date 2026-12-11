import { useEffect, useRef } from "react";
import { useLocale } from "../i18n/LocaleProvider.jsx";
import { CloseIcon } from "./Icons.jsx";

export default function Dialog({ title, onClose, children }) {
  const ref = useRef();
  const { t } = useLocale();
  useEffect(() => {
    const focus = document.activeElement;
    ref.current.showModal();
    return () => {
      ref.current?.close();
      focus?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
    >
      <div className="dialog-body">
        <header className="dialog-head">
          <h2>{title}</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={t("close")}
          >
            <CloseIcon width={18} height={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
