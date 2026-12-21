// O Rei Soneca cá em casa (NPC): o Líder de fato e óculos, com o corpo articulado do Personaije (scripts/personagem).
// Vida normal:
// - passa o tempo no quarto, sentado na cadeira gaming, a jogar o MMO no PC: mão esquerda no teclado, direita no
//   rato, a olhar para o monitor;
// - de vez em quando vai à garagem pelo pátio fumar uma ganza, sentado no sofá velho, a jogar Clash no telemóvel;
// - às vezes, quando o Personaije se senta a fumar na sala, vai lá reclamar do fumo. Fica fodido, mas o Personaije
//   manda sempre: aponta-lhe o caminho e o Soneca volta para o cantinho dele (o PC), a resmungar.
// Com a mira (tecla E) fala-se com ele.
// Por omissão quem joga é ele (quemJoga.ts): começa sentado ao PC, levanta-se ao andar e com a mira senta-se ao PC
// ("Jogar no PC"), vai fumar ao sofá da garagem ("Fumar uma ganza") ou reclama com o Personaije que fuma na sala; a
// resposta é a do costume e o Soneca volta sozinho para o cantinho dele, a resmungar (as teclas não lhe valem).
// Também vê a bola no cadeirão da sala ("Ver televisão") e atira-se para a cama ("Dormir uma soneca"), onde fala a
// dormir e a moca passa. As passas na ganza deixam-no pedrado (JOGADOR.moca: o Jogador balança a câmara e puxa as
// cores) e com a moca diz coisas. As teclas 1 a 4 são gestos: acenar, dançar, músculo e apontar.
// ?soneca=garagem começa no sofá da garagem, ?soneca=ir sai logo para a garagem, ?soneca=sala vai reclamar sempre
// que o Personaije se senta (junta-se bem com ?personaije=sala) e ?soneca=0 tira-o de casa.
// O código está repartido: sonecaLugares.ts (o modelo, os lugares, as rotas e as passadas), sonecaFalas.ts,
// sonecaEcras.ts (o MMO, a bola e o Z), sonecaEstado.ts (o estado partilhado), sonecaModos.ts (sentado, a andar, na
// sala, livre e a porrada), sonecaGanza.ts (a ganza, os bafos e as beatas) e sonecaPose.ts (o olhar, as mãos, deitado
// e o que vai para o Jogador); aqui fica o componente.
import { useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Oculos, useMeta } from '../three/LiderV2'
import { Personagem, type AlvoMao, type EstadoPersonagem, type PersonagemHandle } from '../three/Personagem'
import { useAcoes } from './acoes'
import { aFalar, dizer, precarregar } from './fala'
import { useInterativo } from './interacao'
import { JOGADOR } from './quemJoga'
import { mover, partir, roda, texturaSombra, VIDA, type Andante } from './npc'
import { precarregarTosse } from './somTosse'
import { precarregarGanza } from './somGanza'
import { desafiar, LUTA } from './luta'
import { PEDIDO, type Pedido } from './pedido'
import { INV } from './inventario'
import { OCUPANTES } from './portas'
import { CONFRONTO } from './confronto'
import { CABECA, CAMA, COLISAO_SONECA, EU, EU_LIVRE, GARAGEM, INICIO, LONGE, LUGARES, NOME, P, P_, PASSADA, PASSADA_EU, PASSADA_FODIDO, PC, q, QUARTO, SONECA, TV_ECRA, type Destino } from './sonecaLugares'
import { FALAS_ANDAR, FALAS_GARAGEM, FALAS_PC, FALAS_TOSSE, GESTOS, RECLAMAR_VOZ } from './sonecaFalas'
import { ecraBola, ecraJogo, texturaZ } from './sonecaEcras'
import { novoEstado, novoQuadro, type Npc } from './sonecaEstado'
import { andar, livre, porrada, sala, sentado } from './sonecaModos'
import { atirarBeata, criarBeatas } from './sonecaGanza'
import { MEIO, olhar, pose, pousarMaos } from './sonecaPose'

export { COLISAO_SONECA, INICIO_SONECA } from './sonecaLugares'
export { texturaZ } from './sonecaEcras'

precarregar(RECLAMAR_VOZ.som)
precarregarTosse()
precarregarGanza()

export function Soneca() {
  if (INICIO === '0') return null
  return (
    <Suspense fallback={null}>
      <NPC />
    </Suspense>
  )
}

function NPC() {
  const meta = useMeta()
  const grupo = useRef<THREE.Group>(null)
  const alvoMira = useRef<THREE.Mesh>(null)
  const p = useRef<PersonagemHandle>(null)
  const naGaragem = INICIO === 'garagem'
  const inicio = naGaragem ? GARAGEM : PC
  const alvoPC = useRef<THREE.Mesh>(null)
  const alvoGaragem = useRef<THREE.Mesh>(null)
  const alvoStash = useRef<THREE.Mesh>(null)
  const alvoTV = useRef<THREE.Mesh>(null)
  const alvoCama = useRef<THREE.Mesh>(null)
  const sombraRef = useRef<THREE.Mesh>(null)
  const ecraTV = useRef<THREE.Mesh>(null)
  const zzz = useRef<THREE.Group>(null)
  /** 0 = de pé, 1 = deitado na cama */
  const deitar = useRef(0)
  const maos = useMemo(
    () => ({
      Left: { p: new THREE.Vector3(), dedos: new THREE.Vector3(), palma: new THREE.Vector3(), polo: new THREE.Vector3(), w: 0 } as AlvoMao,
      Right: { p: new THREE.Vector3(), dedos: new THREE.Vector3(), palma: new THREE.Vector3(), polo: new THREE.Vector3(), w: 0 } as AlvoMao,
    }),
    [],
  )
  const estado = useRef<EstadoPersonagem>({ andar: 0, ritmo: PASSADA.vmax / SONECA.andarVel, cigarro: 0, consumido: 0, acesa: 0, olhar: new THREE.Vector2(), sentar: EU_LIVRE ? 0 : 1, assento: inicio.assento, maos, telemovel: 0 })
  const S = useRef(novoEstado(inicio))
  const A = useRef<Andante>({ rota: QUARTO, i: 1, pos: EU_LIVRE ? JOGADOR.corpo.clone() : new THREE.Vector2(inicio.x, inicio.z), yaw: EU_LIVRE ? Number(q.get('yaw') ?? 0) + Math.PI : inicio.yaw, v: 0, porta: 0, tapado: 0 })
  // como jogador, começa sentado ao PC: os pés são do Soneca até se levantar
  if (EU && !EU_LIVRE && !JOGADOR.auto && S.current.t === 0) {
    JOGADOR.auto = true
    JOGADOR.corpo.set(inicio.x, inicio.z)
  }
  const ocupante = useMemo(() => ({ x: A.current.pos.x, z: A.current.pos.y }), [])

  // a ganza: a tecla do bafo (quem joga) e as beatas atiradas para o chão
  const pedidoBafo = useMemo<Pedido>(
    () => ({
      tecla: 'E',
      texto: 'Dar um bafo',
      fazer: () => {
        S.current.querBafo = true
        S.current.tecla = true
      },
      largar: () => void (S.current.tecla = false),
      resta: 1,
    }),
    [],
  )
  /** o chiar da ganza enquanto puxa */
  const somPuxar = useRef<{ nivel: (x: number) => void; parar: () => void } | null>(null)
  const pedidoAcender = useMemo<Pedido>(() => ({ tecla: 'E', texto: 'Acender uma ganza', fazer: () => void (S.current.querAcender = true) }), [])
  // (a tecla muda: R ao lado de acender, E quando não há ganzas enroladas)
  // na sala, depois de levar com a resposta: ou se vai para o quarto, ou resolve-se isto lá fora
  const pedidoPorrada = useMemo<Pedido>(() => ({ tecla: 'R', texto: 'Resolver isto lá fora', fazer: () => void desafiar() }), [])
  const pedidoEnrolar = useMemo<Pedido>(() => ({ tecla: 'R', texto: 'Enrolar uma ganza', fazer: () => void (S.current.querEnrolar = true) }), [])
  const enrolarW = useRef(0)
  const enrolando = useRef<THREE.Group>(null)
  const beatas = useMemo(criarBeatas, [])
  const proxBeata = useRef(0)

  useEffect(() => {
    OCUPANTES.add(ocupante)
    if (import.meta.env.DEV) (window as unknown as { __soneca: unknown }).__soneca = { s: S.current, e: estado.current, ir: (d: Destino) => irPara(d), g: () => grupo.current }
    return () => {
      if (EU) PEDIDO.lista.length = 0
      somPuxar.current?.parar()
      OCUPANTES.delete(ocupante)
      COLISAO_SONECA[4] = 100
      VIDA.soneca.anda = false
      VIDA.discussao = 'nada'
      if (EU) JOGADOR.auto = false
    }
  }, [ocupante])

  useInterativo(alvoMira, () => ({
    nome: `Falar com o ${NOME}`,
    fazer: () => {
      const s = S.current
      if (s.conversa > 0 || s.modo === 'sala') return
      s.conversa = 4
      const lista = s.modo === 'andar' ? (s.fodido ? ['Agora não!'] : FALAS_ANDAR.slice(0, 1)) : s.lugar === PC ? FALAS_PC : FALAS_GARAGEM
      dizer(NOME, lista[s.falas++ % lista.length])
    },
  }))

  /** quem joga vai sentar-se num lugar: anda até lá sozinho (direito, está perto) */
  const irPara = (destino: Destino) => {
    const s = S.current
    if (s.modo !== 'livre') return
    const L = LUGARES[destino]
    s.modo = 'andar'
    s.destino = destino
    s.t = 0
    partir(A.current, [P_(A.current.pos), P(L.x, L.z)])
  }
  useInterativo(alvoPC, () => ({ nome: S.current.modo === 'livre' ? 'Jogar no PC' : '', fazer: () => irPara('pc') }))
  useInterativo(alvoGaragem, () => ({ nome: S.current.modo === 'livre' ? (INV.ganzas.length ? 'Fumar uma ganza' : 'Sentar no sofá') : '', fazer: () => irPara('garagem') }))
  // o stash na mesinha: vai sentar-se no sofá e enrola lá
  useInterativo(alvoStash, () => ({
    nome: S.current.modo === 'livre' ? 'Enrolar uma ganza' : '',
    fazer: () => {
      if (S.current.modo !== 'livre') return
      irPara('garagem')
      S.current.querEnrolar = true
    },
  }))
  useInterativo(alvoTV, () => ({ nome: S.current.modo === 'livre' ? 'Ver televisão' : '', fazer: () => irPara('tv') }))
  useInterativo(alvoCama, () => ({ nome: S.current.modo === 'livre' ? 'Dormir uma soneca' : '', fazer: () => irPara('cama') }))

  // gestos (só de pé e à vontade): teclas 1 a 4, ou na barra de ações (F)
  const gesto = (g: (typeof GESTOS)[string]) => {
    p.current?.gesto(g[0])
    if (g[1]) dizer(NOME, g[1], 2.2)
  }
  useAcoes(20, () => (EU && S.current.modo === 'livre' && !LUTA.naArena ? Object.values(GESTOS).map((g) => ({ nome: g[2], fazer: () => gesto(g) })) : []))
  useEffect(() => {
    if (!EU) return
    const baixo = (ev: KeyboardEvent) => {
      const g = GESTOS[ev.code]
      if (!g || ev.repeat || S.current.modo !== 'livre' || LUTA.naArena) return
      gesto(g)
    }
    window.addEventListener('keydown', baixo)
    return () => window.removeEventListener('keydown', baixo)
  }, [])

  const sombra = useMemo(() => texturaSombra(), [])
  const ecra = useMemo(() => ecraJogo(), [])
  const bola = useMemo(() => ecraBola(), [])
  const zMats = useMemo(() => {
    const t = texturaZ()
    return [0, 1, 2].map(() => new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }))
  }, [])
  const relogio = useRef(0)

  const naLuta = useRef(false)
  /** o Soneca para os módulos (sonecaEstado.ts: Npc) e o que se decide em cada frame (Quadro) */
  const sn = useMemo<Npc>(
    () => ({ s: S.current, a: A.current, e: estado.current, p, maos, deitar, enrolarW, naLuta, somPuxar, beatas, proxBeata, pedidoBafo, pedidoAcender, pedidoPorrada, pedidoEnrolar, grupo, sombraRef, zzz, zMats, ocupante }),
    [],
  )
  const quadro = useMemo(novoQuadro, [])

  useFrame((_, dtCru) => {
    const dt = Math.min(dtCru, 1 / 20)
    const s = S.current
    const a = A.current
    const e = estado.current
    s.t += dt
    e.falar = aFalar(NOME) ? 1 : 0
    s.conversa = Math.max(0, s.conversa - dt)
    // o confronto na garagem (confronto.ts): os gestos das falas dele
    if (CONFRONTO.gesto) {
      if (VIDA.confronto === 'discutir') p.current?.gesto(CONFRONTO.gesto)
      CONFRONTO.gesto = null
    }
    // quem o Soneca vê e por quem espera nas portas (como jogador ninguém: é ele)
    const cam = EU ? LONGE : JOGADOR.pos
    const vp = VIDA.personaije

    if (EU) PEDIDO.lista.length = 0
    if (EU) porrada(sn)
    e.isqueiro = 0
    // o que se decide neste frame (sonecaEstado.ts: Quadro)
    const qd = quadro
    qd.dt = dt
    qd.cam = cam
    qd.vp = vp
    qd.maoIsqueiro = 0
    qd.puxando = false
    qd.vAlvo = 0
    qd.yawAlvo = a.yaw
    qd.cigarro = 0
    qd.telemovel = 0
    qd.sentar = 0
    qd.passada = s.fodido ? PASSADA_FODIDO : PASSADA
    qd.baixar = 0
    qd.inclinar = 0
    qd.wPC = 0
    qd.deitarAlvo = 0
    qd.wTV = 0
    qd.olhos = 0
    if (s.modo === 'sentado') sentado(sn, qd)
    else if (s.modo === 'andar') andar(sn, qd)
    else if (s.modo === 'sala') sala(sn, qd)
    if (s.modo === 'livre') livre(sn, qd)
    if (EU) {
      // a moca passa devagar, e a dormir passa logo
      const dorme = s.modo === 'sentado' && s.lugar === CAMA && deitar.current > 0.98
      JOGADOR.moca = Math.max(0, JOGADOR.moca - dt * (dorme ? 0.05 : 0.002))
    }
    // o chiar só enquanto puxa; a tosse: solavancos (Personagem), a câmara a abanar e no fim um desabafo
    if (!qd.puxando && somPuxar.current) {
      somPuxar.current.parar()
      somPuxar.current = null
    }
    e.tosse = THREE.MathUtils.clamp((e.tosse ?? 0) + (s.tosse > 0 ? dt * 5 : -dt * 1.5), 0, 1)
    if (s.tosse > 0) {
      s.tosse -= dt
      if (s.tosse <= 0 && (EU || Math.hypot(JOGADOR.pos.x - a.pos.x, JOGADOR.pos.z - a.pos.y) < 6)) dizer(NOME, FALAS_TOSSE[Math.floor(Math.random() * FALAS_TOSSE.length)], 2.6)
    }
    if (EU) JOGADOR.abanao = e.tosse
    if (s.conversa > 0) {
      qd.vAlvo = 0
      if (s.modo === 'andar') qd.yawAlvo = Math.atan2(cam.x - a.pos.x, cam.z - a.pos.y)
    }

    if (s.modo === 'livre') {
      const vel = JOGADOR.vel.length()
      a.yaw = roda(a.yaw, qd.yawAlvo, (LUTA.naArena ? 9 : PASSADA_EU.vira) * dt)
      if (EU) LUTA.eu.yaw = a.yaw
      a.v = vel
      e.andar += (Math.min(1, vel / 0.6) - e.andar) * Math.min(1, dt * 10)
      e.ritmo = Math.max(vel, 0.6) / SONECA.andarVel
    } else mover(a, e, qd.vAlvo, qd.yawAlvo, dt, qd.passada, s.modo === 'andar')
    e.cigarro = THREE.MathUtils.clamp(e.cigarro + Math.sign(qd.cigarro - e.cigarro) * dt * 1.4, 0, 1)
    e.telemovel = THREE.MathUtils.clamp(e.telemovel! + Math.sign(qd.telemovel - e.telemovel!) * dt * 1.6, 0, 1)
    e.sentar = THREE.MathUtils.clamp(e.sentar! + Math.sign(qd.sentar - e.sentar!) * dt * 0.9, 0, 1)
    deitar.current = THREE.MathUtils.clamp(deitar.current + Math.sign(qd.deitarAlvo - deitar.current) * dt * 0.8, 0, 1)
    olhar(sn, qd)

    pousarMaos(sn, qd)

    const tt = s.t
    const aEnrolar = s.modo === 'sentado' && s.ganza === 'enrolar'
    enrolarW.current = THREE.MathUtils.clamp(enrolarW.current + (aEnrolar ? dt * 1.6 : -dt * 2.2), 0, 1)
    if (enrolando.current) {
      enrolando.current.visible = enrolarW.current > 0.7
      enrolando.current.position.copy(MEIO)
      // deitada de lado a lado (a esquerda dele), a rolar entre os dedos
      enrolando.current.rotation.set(0, a.yaw, 0)
      enrolando.current.children[0].rotation.x = tt * 6
    }

    // o ecrã do PC: o jogo anda quando ele está a jogar (fora disso fica parado)
    relogio.current += dt
    if (relogio.current > 0.2) {
      relogio.current = 0
      ecra.desenhar(performance.now() / 1000, qd.wPC > 0.5)
      if (qd.wTV > 0.5) bola.desenhar(performance.now() / 1000)
    }
    if (ecraTV.current) ecraTV.current.visible = qd.wTV > 0.5

    VIDA.soneca.anda = EU ? s.modo === 'andar' || s.modo === 'sala' : s.modo !== 'sentado' || s.levantar !== null
    VIDA.soneca.x = a.pos.x
    VIDA.soneca.z = a.pos.y
    VIDA.soneca.modo = s.modo === 'andar' ? `andar ${a.i}/${a.rota.length}` : s.modo === 'sentado' ? (Object.keys(LUGARES) as Destino[]).find((k) => LUGARES[k] === s.lugar)! : s.modo === 'livre' ? 'livre' : `sala ${s.fase}`

    pose(sn, qd)
  })

  const oculos = useMemo(
    () => (
      <group matrix={CABECA} matrixAutoUpdate={false}>
        <group position-y={-0.007}>
          <Oculos o={meta.oculos} />
        </group>
      </group>
    ),
    [meta],
  )

  return (
    <>
      {beatas.map((b, i) => (
        <primitive key={i} object={b.g} />
      ))}
      <group ref={grupo}>
        <Personagem ref={p} estado={estado} modelo={SONECA} fumoNoMundo sombra={false} poupar naCabeca={oculos} onMomento={(g) => void (g === 'atirar' && atirarBeata(sn))} />
        {!EU && (
          <mesh ref={alvoMira} visible={false} position={[0, 0.95, 0]}>
            <boxGeometry args={[0.6, 1.9, 0.45]} />
          </mesh>
        )}
        <mesh ref={sombraRef} rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={1}>
          <planeGeometry args={[0.8, 0.8]} />
          <meshBasicMaterial map={sombra} transparent depthWrite={false} />
        </mesh>
      </group>
      {EU && (
        <>
          {/* para a mira: a secretária com o PC e o sofá da garagem */}
          <mesh ref={alvoPC} visible={false} position={[7.72, 0.8, 3.38]}>
            <boxGeometry args={[0.55, 0.9, 0.9]} />
          </mesh>
          <mesh ref={alvoGaragem} visible={false} position={[15.25, 0.55, 5.35]}>
            <boxGeometry args={[0.7, 0.7, 1.1]} />
          </mesh>
          {/* o stash na mesinha da garagem */}
          <mesh ref={alvoStash} visible={false} position={[14.52, 0.52, 5.98]}>
            <boxGeometry args={[0.34, 0.12, 0.62]} />
          </mesh>
          {/* a ganza a meio de enrolar, deitada entre as mãos (de lado a lado) */}
          <group ref={enrolando} visible={false}>
            <group rotation-z={Math.PI / 2}>
              <mesh>
                <cylinderGeometry args={[0.0062, 0.0055, 0.075, 10]} />
                <meshStandardMaterial color="#a9a69d" roughness={0.55} transparent opacity={0.92} />
              </mesh>
              <mesh position-y={-0.045}>
                <cylinderGeometry args={[0.0049, 0.0049, 0.018, 10]} />
                <meshStandardMaterial color="#f7f5ef" roughness={0.75} />
              </mesh>
            </group>
          </group>
          {/* o cadeirão da sala e a cama */}
          <mesh ref={alvoTV} visible={false} position={[2.5, 0.5, 5.5]}>
            <boxGeometry args={[0.9, 1.0, 0.9]} />
          </mesh>
          <mesh ref={alvoCama} visible={false} position={[8.26, 0.4, 2.2]}>
            <boxGeometry args={[2.0, 0.5, 1.35]} />
          </mesh>
          {/* a bola na TV da sala (só ligada quando ele está a ver) */}
          <mesh ref={ecraTV} visible={false} position={[TV_ECRA.x - 0.002, TV_ECRA.y, TV_ECRA.z]} rotation-y={-Math.PI / 2}>
            <planeGeometry args={[0.86, 0.49]} />
            <meshStandardMaterial map={bola.tex} emissive="#ffffff" emissiveMap={bola.tex} emissiveIntensity={0.9} roughness={0.2} />
          </mesh>
          <group ref={zzz} visible={false}>
            {zMats.map((m, i) => (
              <sprite key={i} material={m} />
            ))}
          </group>
        </>
      )}
      {/* o jogo no monitor do quarto (por cima do ambiente de trabalho) */}
      <mesh position={[7.5325, 0.99, 3.6]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[0.47, 0.27]} />
        <meshStandardMaterial map={ecra.tex} emissive="#ffffff" emissiveMap={ecra.tex} emissiveIntensity={0.9} roughness={0.2} />
      </mesh>
    </>
  )
}
