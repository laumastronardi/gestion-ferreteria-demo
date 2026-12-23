import { useEffect, useRef } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Si Tab puede llegar al elemento. En un grupo de radios sólo es tabulable el
 * seleccionado (o el primero si no hay ninguno): si se contaran todos, el
 * "último" podría ser un radio al que Tab nunca llega y el foco se escaparía.
 */
function isTabbable(node) {
  if (node.type === 'radio' && node.name) {
    const group = [...(node.form || document).querySelectorAll(`input[type="radio"][name="${CSS.escape(node.name)}"]`)];
    const checked = group.find((r) => r.checked);
    return node === (checked || group[0]);
  }
  return node.offsetParent !== null || node === document.activeElement;
}

/**
 * Comportamiento de diálogo modal para un contenedor propio (p. ej. un editor
 * a pantalla completa): foco inicial, Tab atrapado adentro, Esc llama a
 * `onEscape`, bloquea el scroll de la página y al cerrar devuelve el foco al
 * elemento que lo abrió.
 */
export function useFocusTrap(containerRef, { onEscape, initialFocusRef } = {}) {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    (initialFocusRef?.current || container.querySelector(FOCUSABLE) || container).focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onEscapeRef.current?.();
        return;
      }
      if (e.key !== 'Tab') return;
      const nodes = [...container.querySelectorAll(FOCUSABLE)].filter(isTabbable);
      if (nodes.length === 0) {
        e.preventDefault();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
    };
    // Sólo al montar/desmontar: las refs son estables.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
