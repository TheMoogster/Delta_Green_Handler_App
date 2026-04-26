/**
 * Delta Green dice conventions.
 *
 * Core roll is d100 vs a skill. Success tiers:
 *   - Success: roll <= skill
 *   - Failure: roll > skill
 *   - Critical success: skill matches (doubles: 11, 22, ..., 99, 100) AND <= skill
 *     OR exactly 01.
 *   - Fumble: doubles AND > skill, OR exactly 100.
 *
 * Lethality: a d100 is rolled against the lethality %; on success the target is
 * killed outright. On failure, tens + ones of the d100 become d10 damage.
 *
 * These match the Delta Green Agent's Handbook interpretation; GMs vary
 * slightly on fumble rules. Loose — GM can just read the numbers.
 */

export type DgSuccess = 'critical-success' | 'success' | 'failure' | 'fumble'

export interface DgRoll {
  roll: number // 1..100 (100 stands for 00)
  skill: number
  result: DgSuccess
  isDouble: boolean
}

function d100(): number {
  const n = Math.floor(Math.random() * 100) + 1
  return n // we let 100 represent "00" (100)
}

export function rollSkill(skill: number): DgRoll {
  const roll = d100()
  const isDouble = roll === 100 || roll % 11 === 0
  const succeeded = roll <= skill
  let result: DgSuccess
  if (roll === 1) result = 'critical-success'
  else if (roll === 100) result = 'fumble'
  else if (isDouble && succeeded) result = 'critical-success'
  else if (isDouble && !succeeded) result = 'fumble'
  else result = succeeded ? 'success' : 'failure'
  return { roll, skill, result, isDouble }
}

export interface DgLethalityRoll {
  roll: number
  lethality: number
  killed: boolean
  /** Damage to apply if not killed outright. */
  damage: number
}

export function rollLethality(lethality: number): DgLethalityRoll {
  const roll = d100()
  const killed = roll <= lethality
  // Damage = tens + ones of d100 (if 00, both are 0 -> use 10).
  const tens = Math.floor(roll / 10)
  const ones = roll % 10
  const damage = roll === 100 ? 10 : tens + ones
  return { roll, lethality, killed, damage }
}

/** Generic polyhedral for damage, SAN loss etc. "1d6", "1d10", "2d6+2". */
export function rollDice(expr: string): { total: number; rolls: number[]; modifier: number } {
  const match = expr.trim().match(/^(\d+)d(\d+)\s*(?:([+-])\s*(\d+))?$/i)
  if (!match) throw new Error(`Invalid dice expression: ${expr}`)
  const n = parseInt(match[1], 10)
  const sides = parseInt(match[2], 10)
  const sign = match[3] === '-' ? -1 : 1
  const modifier = match[4] ? sign * parseInt(match[4], 10) : 0
  const rolls: number[] = []
  for (let i = 0; i < n; i++) rolls.push(Math.floor(Math.random() * sides) + 1)
  const total = rolls.reduce((a, b) => a + b, 0) + modifier
  return { total, rolls, modifier }
}
