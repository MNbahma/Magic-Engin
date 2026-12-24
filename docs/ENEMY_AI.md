# Enemy AI: tactical behavior pass

## Individual roles

| Role | Decision policy |
|---|---|
| Melee | Pursues the player, alternates a lateral approach direction, and either takes an attack opportunity or holds a perimeter position while circling. |
| Ranged | Preserves distance, retreats when pressured, advances when too far away, strafes during recovery, and only starts or completes a shot with clear line of sight. Ranged reserves without a firing slot reposition around a support distance. |
| Heavy | Moves deliberately, has a longer windup and recovery, and uses a stronger visual windup scale. Only one heavy enemy may begin an attack cycle at a time. |

## Group coordination

`EnemySquadTactics` assigns a limited number of new attack opportunities per role:

- Up to two melee enemies may enter an attack cycle.
- Up to two ranged enemies may enter an attack cycle.
- Up to one heavy enemy may enter an attack cycle.

Windups and recoveries already in progress keep their reservations until they finish. When a slot is occupied, other melee and heavy enemies maintain a reserve distance and circle rather than stacking directly on the player; ranged reserves maintain a wider support distance and reposition. Selection is deterministic: committed attacks are preserved, then the closest eligible enemies are selected, with enemy ID as a tie-breaker.

This is a simple combat pacing coordinator, not a full squad planner, threat model, or player-behavior predictor.

## Navigation

The runtime adds local steering around nearby colliders. When the direct approach ray is blocked, it compares left and right clearance rays and biases movement toward the clearer side. Existing crowd separation affects pursuit, retreat, and strafing. This is local obstacle avoidance, not a navigation mesh or global pathfinding system.

## Safety and determinism

- Orbit direction is assigned deterministically from the enemy ID.
- AI decision logic stays in the pure domain layer; Rapier raycasts and movement remain in EnemySystem.
- Attack slot selection is deterministic for the same member state and distances.
- Invalid or negative frame deltas do not move windup timers backward.
- Ranged attacks are cancelled when line of sight is lost during windup.
- A reserved attack is not cancelled merely because another enemy's priority changes.

## Tuning notes

Attack slot counts and reserve distances are provisional. They need browser playtesting with real arena layouts and Rapier colliders. In particular, local steering can still fail in U-shaped or enclosed geometry; that requires navmesh/path planning or a dedicated navigation graph.
