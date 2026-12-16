// Metros. As costas encostam à parede e o assento fica virado para +X.
export const SOFA_SALA = { x: 1.98, z: 7.47, frente: 0.88, altura: 0.385, encosto: 0.335 }

// A origem do modelo fica entre os pés. Reservar espaço para os calcanhares
// e os gémeos entre os tornozelos e a frente da almofada.
export const PES_SALA = { x: SOFA_SALA.x + SOFA_SALA.frente + 0.205, z: SOFA_SALA.z }
export const ASSENTO_SALA = {
  // Centro da anca até à pele sob a coxa, já com a almofada a ceder cerca de 1 cm.
  altura: SOFA_SALA.altura + 0.12,
  recuo: 0.356,
}

// Posição dos olhos na pose recostada, para a conversa na sala.
export const OLHOS_SALA = { x: PES_SALA.x - ASSENTO_SALA.recuo - 0.116, y: 1.19, z: PES_SALA.z }
