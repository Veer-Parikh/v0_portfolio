import type * as THREE from "three"
import type { Opening } from "../opening"
import type { Shadows } from "./ground"
import type { View } from "./kit"
import type { Part } from "./nameplate"
import { Pieces } from "./pieces"
import { Player } from "./player"
import type { Prints } from "./prints"
import { Tunnel } from "./tunnel"

/*
 * What comes before the shelf. A visit gets one of three acts. Each starts from Veer's name alone in
 * the room and ends with the distance empty, ready for the discs to fly in.
 */

/** Words on the page that belong beside something in the room, in CSS pixels. */
export type Label = { show: number; x: number; y: number }
export type Moment = {
  dt: number
  time: number
  /** How much of it has played. */
  p: number
  view: View
  camera: THREE.PerspectiveCamera
  lamp: THREE.Vector2
  /** The visitor's own pointer is moving about, rather than the lamp by itself. */
  hand: boolean
  /** The words of the title, and the hole in the dot of its i. */
  title: { x: number; y: number; size: number }[]
  hole: { x: number; y: number; r: number }
}
export interface Act {
  /** What stands in the room itself. */
  readonly group: THREE.Object3D
  /** A scene of its own that is drawn over the room, and how. */
  readonly inside?: THREE.Scene
  render?(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void
  /** What the name does meanwhile. */
  readonly part: Part
  /** It is dark all round, so the header has to be light. */
  readonly night: boolean
  readonly labels: Label[]
  update(m: Moment): void
  drag?(px: number, dt: number): void
  shadows?(s: Shadows): void
}

export const perform = (opening: Opening, prints: Prints): Act =>
  opening === "grooves" ? new Tunnel(prints) : opening === "pieces" ? new Pieces() : new Player(prints)
