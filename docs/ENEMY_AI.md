# Enemy AI: tactical behavior pass

## Current behaviors

| Role | Decision policy |
|---|---|
| Melee | Pursues the player, alternates a lateral approach direction at close range, then commits to a short telegraphed attack. |
| Ranged | Tries to preserve distance, retreats when approached, advances when too far away, strafes during recovery, and only starts or completes a shot while line of sight is clear. |
| Heavy | Moves deliberately, has a longer windup and recovery, and uses a stronger visual windup scale so its attack is easier to read. |

## Navigation

The runtime adds local steering around nearby colliders. When the direct approach ray is blocked, it compares left and right clearance rays and biases movement toward the clearer side. Existing crowd separation now also affects retreating and strafing movement. This is local obstacle avoidance, not a navigation mesh or global pathfinding system.

## Safety and determinism

- Orbit direction is assigned deterministically from the enemy ID.
- AI decision logic stays in the pure domain module; Rapier raycasts and movement remain in EnemySystem.
- Invalid or negative frame deltas do not move windup timers backward.
- Ranged attacks are cancelled when line of sight is lost during windup.

## Tuning notes

The current distance thresholds and steering strengths are provisional. They need browser playtesting with real arena layouts and Rapier colliders. In particular, local steering can still fail in U-shaped or enclosed geometry; that requires navmesh/path planning or a dedicated navigation graph.
