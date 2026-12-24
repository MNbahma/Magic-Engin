# Runtime implementation: Blood and Necromancy

Branch: feature/blood-necromancy-runtime

## Blood status runtime
- Bleeding is represented as up to three independent layers per target.
- Each layer deals 2 damage per second for 4 seconds and does not refresh another layer.
- Status damage is advanced by simulation delta, not render frames.
- Blood spells apply a layer only to living enemy targets.
- Target death removes any outstanding bleeding layers.
- Reset clears all timed status records.

## Factions
- player and undead are allies.
- enemy is hostile to both player and undead.
- neutral targets are non-hostile training dummies.
- Enemy AI chooses the nearest hostile target from player and eligible undead summons.
- Enemy projectiles use swept collision against both player and undead targets.

## Corpse lifecycle and summoning
- Eligible melee, ranged and heavy enemy deaths create independent, non-colliding corpses.
- A corpse is available for 25 seconds and can be consumed only once.
- Up to 12 corpses are retained; oldest is evicted at capacity.
- Raising reserves the corpse, checks command capacity and mana, then commits the corpse once the summon exists.
- Failed mana checks or summon construction release the corpse and refund any spent mana.
- Summons live for 18 seconds and consume one command slot; heavy summons consume two.
- Summon HP and damage are 55% of the wave-scaled source enemy; movement speed is 85%.

## Commands
- Default Follow/Assist.
- N: raise the corpse closest to the aim point.
- K: hunt the enemy near the aim point.
- G: guard the player.
- H: hold the aim point.
- J: death march to the aim point for 4 seconds, 30% movement speed bonus, 8 second cooldown and no damage bonus.

These bindings are temporary runtime controls; final remapping belongs to the UI/input stage.

## Validation
Pure domain tests cover faction relations, independent bleeding layers, corpse reservation and expiry, and summon stat/capacity rules. Runtime integration tests cover blood status application. Browser/Rapier pathing and combat behaviour still require interactive validation.
