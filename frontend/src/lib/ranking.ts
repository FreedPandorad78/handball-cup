/**
 * Puesto de cada elemento de una lista YA ordenada de mayor a menor, con
 * empates compartidos al estilo deportivo: 21, 20, 20, 19 → 1, 2, 2, 4.
 *
 * Antes la tabla de goleadores numeraba por índice y, con el mismo número de
 * goles, uno salía 2.º y el otro 3.º según el orden alfabético.
 */
export function puestosConEmpate<T>(lista: T[], valor: (item: T) => number): number[] {
  const puestos: number[] = [];
  lista.forEach((item, i) => {
    const empataConAnterior = i > 0 && valor(lista[i - 1]) === valor(item);
    puestos.push(empataConAnterior ? puestos[i - 1] : i + 1);
  });
  return puestos;
}
