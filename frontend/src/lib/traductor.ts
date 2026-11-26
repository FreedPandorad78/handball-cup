/**
 * Que la página no se caiga con el traductor del navegador (Chrome, Safari,
 * Edge). El traductor cambia cada texto por sus propios <font>; después React
 * quiere quitar o poner algo junto a un texto que ya no está donde lo dejó y
 * el navegador lanza NotFoundError: la pantalla queda en blanco. Pasaba, por
 * ejemplo, al tocar «Crear cuenta y empezar» con la página en inglés.
 *
 * Arreglo conocido (facebook/react#11538): si el nodo ya no es hijo de ese
 * padre, quitarlo no hace nada (ya no está) e insertar antes de él agrega al
 * final. Solo cambia algo en ese caso, que sin el arreglo es un error seguro.
 */
export function aguantarTraductor(): void {
  if (typeof Node !== "function" || !Node.prototype) return;
  const proto = Node.prototype as Node & { __mhcTraductor?: boolean };
  if (proto.__mhcTraductor) return;
  proto.__mhcTraductor = true;

  const removeChild = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return removeChild.call(this, child) as T;
  };

  const insertBefore = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return insertBefore.call(this, node, null) as T;
    return insertBefore.call(this, node, ref) as T;
  };
}
