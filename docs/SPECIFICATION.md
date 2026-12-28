# Ember

**Camplight • Cooperative survival game • Design and implementation specification • Revision 9**

[Play Ember](https://camplight-embers.fastaspen32768.chatgpt.site)

## 1. The promise

You are a flame inside a shared campfire. A friend holds one end of a wet log while you race to the other. The wood pops and a coal lands in the dry grass. You can carry heat to the next log or cool down on the moss and bring the coal home. What you leave behind is the fire the next person inherits.

The team’s first measure of success is **how long the same fire has stayed alive**. Players can drop in for thirty seconds, play through lunch or return after work. The fire has no session limit, scheduled start, daily reset or finish line. It can go out.

Build for one guest through groups of roughly 30 on phones, tablets and computers. One public link opens the same hearth without an account. Use English throughout. Keep the two actions simple enough for two thumbs. Skill comes from choosing a route, controlling heat, judging momentum and deciding when to help.

## 2. First minute

1. **Arrive.** Read the fire number, age and current scene. Pick an optional nickname and join immediately. The camera moves in behind your flame. Only real participants appear as upright flames.
2. **Burn.** Steer to a glowing seam. Bark darkens and the crack brightens as you hold Fan. Another player can meet you there to accelerate the split.
3. **Break.** The log fractures. Both halves tumble into the coals and a log above them can settle lower. A pop, a brief recoil and a spray of sparks mark the moment.
4. **Choose.** You have three seconds to carry heat to another seam. In Pine Hollow, the first split can throw a burning coal beyond the ring. Read its trajectory. Cool on moss, move to the far side of the coal and release Fan as your flame springs up white-gold to send it home. A teammate can finish the next seam while you are out.
5. **Adapt.** A new log lands while weather approaches. A wet log needs two positions. A hollow log opens from its end. A teammate can finish what you started.
6. **Hand over.** Before leaving, check the reserve. One well-placed pinecone can buy the next visitor more than an hour.

## 3. A fire that survives a shift change

### Welcome

Show **Fire #07 · 1:07:08 · Blackstone** as an example of a live title. Display **Previous fire** and **Best** separately. If nobody is tending the fire, show the remaining unattended time and offer **Join the fire**. Entering the welcome screen or reading the instructions must never count as tending the fire.

If the fire has expired, show the next number, the last duration and the record. Offer **Start a new fire**. The first surviving saved fire is #01. Keep any known earlier record. Leave missing previous durations blank or say **No previous fire yet**. Never invent earlier run numbers or durations.

**Practice in a scene** opens a picker for all ten scenes with one rule for each. Start a local solo fire in the selected scene, using the same mechanics and scene rotation. Label it **Practice**. It cannot change public presence, reserve, fire number, results or records. A practice restart returns to the chosen starting scene.

### Four ways to play the same fire

| Situation | What the player sees | What changes |
|---|---|---|
| A solo visitor | One upright flame and one urgent task alongside the wood | The visitor handles one decision at a time, with a slower drop clock during rescues. |
| A growing group | A wider bed, taller flames and more jobs in different directions | The group can split up or concentrate heat. Anyone can change roles by moving. |
| A shrinking group | Fewer jobs and a smaller hot area | Discard excess jobs without penalty. Show the remaining visitor the reserve. |
| An empty camp | The fire number, age and countdown on the welcome screen | The fire ages on stored heat. Weather and tasks cannot damage an empty bed. An existing smother deadline still applies. |

A guest who needs to return to work can make a short, useful contribution. Clear the ash with a pinecone, split a dangerous sixth log or simply buy enough time for a teammate to arrive. No one needs to claim a role, reserve a slot or arrange a common start time.

### The last person leaves

Keep personal warmth and shared heat separate. A player can be at full warmth while the shared fire is almost empty. The departure forecast uses **shared heat**.

While one person remains, show how much time the team would have if they left now. For example, **If you leave now, the fire will last about 4h 30m.** Update that estimate as heat changes. When the last participant leaves or their presence expires, bank the remaining coals. Age continues to advance in real time. Display a countdown on the welcome screen while the fire is unattended.

| Heat at departure | Unattended reserve |
|---:|---:|
| 100% | 6 h |
| 84% | 5 h 02 min 24 s |
| 75% | 4 h 30 min |
| 50% | 3 h |
| 25% | 1 h 30 min |
| 0% | Extinguished |

The reference rule is linear. Multiply the normalized heat by 21,600 seconds to obtain the reserve. While empty, subtract elapsed seconds divided by 21,600 from heat. The fire cannot gain reserve from a visit, a page refresh or a relight request on an active run. It gains reserve through play. A cone adds up to 24 percentage points of shared heat, equivalent to **1 h 26 min 24 s** at an uncapped departure.

The in-game **Leave** control shows a rounded-down estimate. The help panel spells out the forecast, and the empty welcome screen counts down in seconds. Closing the tab or putting it in the background also releases the player. A forgotten foreground tab is still a connected guest. After 13 seconds without steering or fanning it no longer raises group difficulty, but the live simulation continues until the last guest leaves.

**Exception for six logs.** If the ten-second smother countdown has begun, the earlier of the two deadlines wins. Warn the last player of that exact danger. Leaving with four seconds left means four seconds to save the fire even at full heat.

| What happens during an absence | Rule |
|---|---|
| Time, scene and weather | Continue on the server clock. Resume in the scene appropriate to the age. |
| Wood and score | Keep the pile, score and counters. Suspend new drops. Let partial burns cool gradually. |
| Incidents | Clear outstanding tasks without a penalty. Do not accumulate missed events. |
| Visitors | Remove absent flames and input. Joining before expiry resumes the same fire with remaining heat. |
| Expiry | End at the calculated deadline, even when the next request arrives days later. Preserve the completed duration and best time. |

**Worked example.** Someone lights Fire #07 at 10:00, plays alone until 10:03 and leaves at 75% heat. It can last until 14:33. If a colleague arrives at 13:03, the same fire is 3 h 03 min old with 25% heat. If nobody comes, the completed duration is 4 h 33 min. At 18:00 the next visitor can start Fire #08. The extra 3 h 27 min after expiry never count toward the record.

### Failure, revival and relighting

- **Flame out.** At zero personal warmth, stop contributing to the simulation. Lose any carried heat. After 2.1 seconds, **Rekindle** brings the player back to the center at full warmth if the shared fire survives.
- **Cold ashes.** Shared heat reached zero.
- **Smothered.** Six intact logs covered the coals for ten continuous seconds. Splitting any log before the deadline clears the countdown.
- **Results.** Show the fire number, scene, cause, **We kept it alive for** and the elapsed duration. Report flames joined, logs burned, pinecones collected, embers rescued, fires prevented, bottles cleared, perfect dinners, team score and best time. Close with **Every flame mattered.** Offer **Start a new fire** and **Main menu**.
- **History.** A relight increments the number exactly once, stores the completed duration as Previous and keeps the longest completed duration as Best. Two guests starting together join one new run. Returning to the menu or losing a personal flame cannot reset the team.

Count guest participations, including later visits. A name is a display label and cannot identify a unique person. Use MM:SS below an hour and H:MM:SS thereafter. Keep accumulating hours across days.

## 4. Controls and physical play

| Intent | Touch or mouse | Keyboard |
|---|---|---|
| Steer and adjust speed | Drag the fixed left thumbstick | WASD or arrow keys |
| Stoke and charge | Hold Fan on the right | Hold Space |
| Nudge nearby objects | Tap Fan | Tap Space |
| Release a full 360° shockwave | Hold Fan and lift on the white-gold flare | Hold Space and release on the white-gold flare |
| Change camera distance | Pinch or use the wheel | Plus and minus |
| Hide or restore controls | Eye icon, then double-tap the scene | H |

The stick has a 14% radial dead zone and a linear response to full speed. Normalize diagonals. Release to stop. Track and capture the stick and Fan using separate pointer IDs. Either thumb can leave its control without cancelling the other. Clear input on interruptions, visibility changes and focus loss. Ignore an accidental tap next to Fan. Terrain gestures affect the camera only.

Show **read-only** guidance. The marker points toward the active seam, a rescue, a cone or home. Its position follows the camera. Use a short trail to suggest the push direction. There is no automatic travel, object collection, aiming shortcut, firing or thrown weapon. A stationary player cannot resolve every task by holding Fan.

### Contact and release

- A flame moving into an object within 0.64 m guides it ahead of the flame. A forward cone of approximately 60° on either side of the heading gently corrects sideways drift. Glancing contact deflects the object.
- Use your position to aim. Walk around a pinecone until it sits between your flame and the coals. For a bottle, stand on the inside with the bottle between you and the rim. You can stop moving before releasing. If two objects are on opposite sides, one release sends them in opposite directions.
- Retain momentum after contact. Apply drag and rolling displacement. Use a soft rebound at radius 4.54 m, leaving room for a flame to get behind the object. A second player can redirect a moving object.
- Start four pinecones at about radius 3.98 m. Crossing the hot edge consumes one cone, restores 24 points of team heat and 36 points of warmth to each living participant on a 100-point scale, and awards 65 team points. Respawn it after 15.6 seconds.

### Fan and the 360° shockwave

One thumb steers. The other controls the size of the flame and the timing of a single pulse. Holding Fan also continues to heat wood. The stick direction has no effect on a shockwave unless the two centers coincide.

| Gesture or stage | What the player sees | Physical response |
|---|---|---|
| Quick tap, up to 0.25 s | A few sparks scatter outward. | Nudge loose objects within 0.68 m. |
| Build | The flame grows, then dips during the final 165 ms before the flare. | Releasing early delivers a partial push. Holding still heats nearby wood. |
| White-gold flare, 340 ms | The flame springs upright, the center turns white-gold and a few sparks rise. A short sound is optional. | Release for a full 360° push within 0.96 m. |
| Late | The flame returns to orange and settles. | A late release gives a weaker push. Keep holding to try again. |

Each press starts a 1.68 s cycle. Choose a fresh start time for the flare between 550 and 1,120 ms into that cycle. Exclude times less than 105 ms from the last choice. Pick again at the start of each subsequent cycle if the player keeps holding. Repeated key events and additional frames never change the current target. The full-strength window includes the first instant of the flare and ends 340 ms later. A missed window never fires automatically.

Players should be able to time the push with sound and interface cues turned off. Use the same clock for the dip, the white-gold flare and the release calculation. Keep nicknames moving smoothly above the flames. In normal view, a thin arc and a small moving dot follow the rim of Fan. Hide both in quiet mode. Keep the ground clear during charging. On release, scatter short outward streaks for about 0.55 s. Give full-strength releases a brief camera response. Restrain effects for distant players and reduced motion. A cancelled gesture, lost capture or interrupted app produces no pulse.

Evaluate all loose objects from the same release point. Use the outward radial vector for each. Let P be normalized pulse strength, 0.25 for a tap, up to 0.59 when released outside the flare and 1 during the flare. Interpolate the radius linearly from 0.68 m at P = 0.25 to 0.96 m at P = 1. The impulse speed before drag is (2.7 + 4.9P) × (1 − 0.28 × (distance / radius)²) m/s. Objects outside the radius receive no impulse. Personal warmth, score and wood progress are separate from this movement.

Other flames receive a gentle displacement of at most 0.44 m. They retain steering and take no direct damage. Allow at most one such displacement per player every 0.76 s. The emitting flame stays in place. If two players release together, combine their forces before applying limits.

### Personal warmth

Use normalized values between zero and one. A new guest starts at full warmth. Normal travel speed is 3.35 m/s and the outer movement radius is 5.30 m.

| Situation | Warmth change per second |
|---|---:|
| Safe, inside the hot bed | +0.25 |
| Outside in fair weather | −0.092 |
| Outside in a gale | −0.156 |
| Outside in rain or squall | −0.27 |
| Inside but exposed to rain | −0.16 |
| On forest moss above 55% warmth | −0.48 |
| Near an active Blackstone heat source | +0.42 |
| Safely huddled in High Altitude | +0.52 |

The center within 0.63 m and a strip within 0.46 m of a log axis provide rain shelter inside the bed. Cut wood shelters for 3.1 seconds. Unprotected gales cause lateral drift, stronger in Red Dunes. Let the flame shrink as personal warmth falls and the bed dim as shared heat falls.

## 5. Wood, timing and scoring

Start at 84% team heat with two pine logs and one wet oak. Schedule the first new log at six seconds, subject to pile and incident pressure. Fill six slots cyclically. The gameplay type can change when a slot is reused.

| Slot | X in m | Z in m | Yaw in radians |
|---|---:|---:|---:|
| 1 | 0.08 | −0.93 | 0.225 |
| 2 | 1.75 | 1.32 | 0.39 |
| 3 | −1.76 | 1.31 | −0.29 |
| 4 | 0 | 0.18 | 1.04 |
| 5 | 1.08 | −0.05 | −0.88 |
| 6 | −1.08 | −0.05 | −1.28 |

### Each log has a route

| Wood | How to split it |
|---|---|
| Pine | Concentrate at the midpoint. |
| Wet oak | Heat the first end to 42%, then finish the other end within four seconds. The positions are 0.65 m on either side of center. A teammate waiting at the far end adds 27 percentage points of burn. Missing the window resets progress to 18%. |
| Hollow | Enter from the end 1.01 m along the log. At 24% burn, move to the center to finish it. |
| Resin | Heat the center and ease off Fan before the break. Strong fanning at fracture can eject a coal if room remains for a rescue. |
| Frosted bark | Thaw the midpoint before the underlying wood can burn. The active target then follows the wood type. |

All wood fractures across its middle. The heating route and the physical break plane are separate. New arrivals can receive heat after 0.65 seconds. Flames within 0.48 m of the current target contribute.

### Burn and chain

One player adds 0.232 burn per second. For N players on a joint, use the smaller of 0.71 and 0.422 + 0.073 × (N − 2) when N is at least two. Let F be their mean Fan impulse. Fan repeats every 0.62 seconds and decays by 1.14 per second from full strength.

- Apply a draft multiplier of 1 + 1.25F in fair weather, 0.8 + 1.35F in rain or 0.21 + 2.35F in still air.
- Divide by 1 + 0.087 × max(0, L − 2), where L is the intact log count. An unattended joint loses 0.009 burn per second, or 0.025 in rain.
- At full progress, count one split. Award 100 points times the current chain multiplier. Splits within 5.5 seconds build a chain up to 5×. Add 50 for working together on a joint for more than 0.48 seconds.
- Give every contributor at the split a three-second **Rush**. Raise speed to 4.60 m/s, brighten the flame, widen the camera slightly and show an arc of sparks. Reach another landed, thawed log in time to add 32 percentage points of burn. Apply this bonus once per log, including simultaneous arrivals.

Shared heat drains by 0.009 + 0.00165L per second. Add 0.005 in rain or squalls, 0.013 in still air or 0.004 in gales. Offset the loss by the strongest Fan impulse in the bed times 0.005, or 0.048 in still air. At baseline a split restores 0.112 divided by min(4, 1 + 0.56 × (active players − 1)). Clamp heat to the range 0–1.

### Ash and recovery

Missing a hazard hurts twice. First, the fire loses heat. Then ash builds up and reduces the heat recovered from every split. A player who spends the whole visit on the wood pile can eventually starve the fire.

Let C be the team’s incident capacity in the table below. Each missed hazard costs 0.11 divided by the square root of C in shared heat and adds 0.27 divided by C to ash. Clamp ash between zero and one. Multiply the baseline heat from each split by **1 − 0.75 × ash**. At full ash, a solo split restores just 2.8 percentage points instead of 11.2. Completing a recovery task clears 0.55 ash. Delivering a pinecone clears all ash. Cooking bonuses have no effect on ash.

### Pressure changes with the crowd

Count living players who joined, moved or fanned recently. The activity window is 13 seconds. Recalculate difficulty in both directions. A shrinking team must never inherit a full set of group tasks. Trim excess incidents without charging a failure. The target hot radius is 3.12 m plus 0.055 m per additional active player, capped at 3.52 m. Ease the radius toward that target at 0.12 m/s. Nearby flames grow brighter and taller together.

| Active players | Maximum simultaneous incidents alongside the wood pile |
|---:|---:|
| 1 | 1 |
| 2–3 | 2 |
| 4–6 | 3 |
| 7–12 | 4 |
| 13–30 | 6 |

The ordinary solo log interval starts at 7.4 seconds and shortens by 0.056 seconds per completed split to a floor of 5.55 seconds. Divide by min(8, 1 + 0.57 × (active players − 1)), with a final floor of 0.76 seconds. Every fourth ordinary arrival brings a second drop within 1.15 seconds when space allows. Speed up replenishment when the pile is nearly empty. During a solo rescue, advance the ordinary drop clock at 57.5% speed. Keep a scheduled second drop on time. Cooking leaves the normal pace unchanged.

The first scheduled incident arrives around 6.7 seconds after ignition. A split can trigger one sooner. Subsequent base gaps rotate between 16.50, 18.19 and 19.88 seconds, divided by incident capacity with a minimum gap of 3.6 seconds. Avoid scheduling a new incident as a scene ends.

## 6. Ten changing scenes

Change scene every **three minutes** of fire age. Each fire takes the ten places in an order picked by chance when it is lit, the same for everyone around it. Repeat that 30-minute cycle indefinitely. Preserve the fire, players, warmth, pile and score. Clear previous scene tasks without penalty. Reset local snowmelt and temporary stone effects. Weather windows repeat each minute, with four seconds of warning. Times between windows are calm.

| Scene | Main decision | 13–21 s | 29–38 s | 46–56 s |
|---|---|---|---|---|
| Pine Hollow | Cool on moss, cross dry grass and push a stray coal home. | Rain | Still air | Squall |
| Snowdrift | Thaw frozen bark, clear ice and avoid a flood. | Gale | Still air | Gale |
| Blackstone | Roll a coal through a groove to charge a stone. | Still air | Gale | Still air |
| Red Dunes | Clear sand with Fan and shelter behind wood in strong wind. | Gale | Still air | Gale |
| Storm Coast | Push a drifting coal inland against the rising tide. | Rain | Squall | Rain |
| Crystal Cave | Fan blocked vents to restore airflow. | Still air | Still air | Gale |
| Autumn Forest | Push dry leaves in, wet leaves out and protect dry ground. | Gale | Rain | Still air |
| Rainforest | Leave the impact area before a heavy drop hits. | Rain | Squall | Rain |
| High Altitude | Huddle near a teammate and fan the vent. | Gale | Still air | Gale |
| Festival Camp | Balance the grill or coffee, clear litter and dodge interruptions. | Still air | Gale | Rain |

### Hazards and opportunities

- **Dry ground.** The four green lanes run along the two central axes, within 0.53 m of either axis. Outside the bed, use them to cool below 62% warmth. A hotter flame lingering on dry ground beyond the rim can scorch it and cost the team heat. An overheated rescue near a coal on dry grass can ignite it in about a second. Guide the coal back before its 15.6-second deadline.
- **Snow.** On arrival, frost lightly burned wood. Frost two out of every three new logs. Thaw at 0.55 + 0.54F per second, adding 0.32 for a team. Excess Fan and hot flames near snowbanks raise snowmelt. With no excess heat, melt falls by 0.15 per second. Warn above 64%. At full melt, subtract 16 percentage points of shared heat and reset the gauge to 5%.
- **Stone.** Approach from behind and steer along the groove. A coal within 0.49 m of the gold slab awards 160 points and restores 24 percentage points of heat. For 12.5 seconds the slab adds 0.017 team heat per second and warms players within 1.15 m.
- **Wind and water.** Gusts push exposed flames. Dune wind also moves cones. On the coast, waves push the loose coal and exposed players toward shore. Rain drops, a splash and a poker target a position. Move more than 0.86 m away before impact at 3.6 seconds. A direct hit costs up to 54 percentage points of personal warmth.
- **Thin air.** In High Altitude, huddle within 0.96 m for faster recovery. When several players are active, a lone worker at a seam burns at 73% speed. A solo visitor retains normal speed.
- **Fire tending.** Fan sand and vents from nearby. Stay near newspaper to burn it. Push plastic bottles, ice, potatoes and wet leaves out of the ring. Bring dry leaves, pinecones and loose embers in. Human interventions use a gloved hand with a short, readable approach and release.
- **Rescues.** A rescued forest coal awards 145 points. Count embers rescued separately from fires prevented. A typical successful task earns 80 points and restores 9.5 percentage points of heat. A failed hazard costs team heat. Process every resolution exactly once.
- **Optional cooking.** A grill or coffee pot starts at 32% heat. Stay roughly 0.47–1.17 m away to warm it gently. Close contact and Fan raise its heat rapidly. Step away to cool it. Accumulate 4.2 seconds between 40% and 80% within 13 seconds. At 100% the bonus is lost. A perfect dinner awards **350 points** and coffee earns **180 points**. Missing either costs no shared heat.

## 7. Camera, material and controls

Use a close perspective follow camera so the player sees part of the arena. Show the grain of bark, the uneven relief of coals and the shadow of a falling object. Follow a flame up the near face of wood so it stays visible. Use shallow focus, heat distortion, soft shadows, bloom and short impact shakes. Respect reduced motion. Sound is optional. Favor close cracks, soft hiss, wind and distinct cues for team splits, deliveries and danger.

Render every guest as the same upright volumetric flame. Motion, draft, warmth, nearby players and Rush alter its appearance. Give each guest a short generated name unless they choose a nickname of up to 16 characters. Separate overlapping silhouettes and labels. Disambiguate duplicate names without changing the model. Keep the local flame legible. Reserve upright flames for participants. Background light comes from coals, glowing seams and sparks.

The compact overlay shows scene, fire number and age, participant count, team heat, intact logs out of six and points. Prioritize imminent smothering and loss of personal warmth over bonus prompts. Use words and motion alongside color. The player count offers an invite link. Quiet mode dims the two thumb controls and keeps names readable.

### Wood and rendering

The reference build uses Three.js, custom WebGL 2 shaders and Cannon-es, with a CPU rendering path for devices without WebGL 2. Use compressed assets and adaptive rendering. The two scanned models are [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk) and [Dead Quiver Trunk](https://polyhaven.com/a/dead_quiver_trunk) from [Poly Haven](https://polyhaven.com/license). Match frost, tint and glow across rendering paths.

Guide intact logs into fixed horizontal positions so all clients agree on reachable targets. Simulate height, tilt, roll, bounce and support contacts against the coal relief and older wood. A falling support can unsettle an upper log. Prepare a matched irregular middle seam, continuous bark UVs and capped interiors. At fracture release two independent rigid bodies with gravity, angular velocity, recoil, friction and collision response. Clear debris after 3.2 seconds, or 2.15 seconds with four or more active players. Replay recent fractures from the shared timestamp. Late arrivals should see the settled pile without replaying old sounds or rewards.

## 8. Persistence and delivery

### Shared simulation

Use one authoritative simulation and persistent storage for the public fire. Save its number, ignition timestamp, current simulation time, heat, ash, pile, cone positions, scheduled drops, incidents, scores, outcome, previous duration and record. Store guest position, warmth, last activity, input, revival and Rush state separately from nickname. Keep camera, sound and control visibility local.

Validate guest input. Use a random session identifier, display name, position, direction, Fan state and a monotonically increasing release number. Deduplicate releases. Interpolate movement between input samples so a player cannot skip contact at ordinary network intervals. Use bounded simulation steps of at most 50 ms during active play. Settle long unattended gaps directly against wall time.

Use a revision check for every shared update. Parallel clients cannot advance time twice, claim one cone twice or start two fires. Use server time for expiry and shared events. Mark disconnections clearly. Never merge local offline points or practice results into the shared fire.

Draw moving objects every frame. Simulate contact locally between network samples using the same drag, tide and stone-channel rules as the server. Keep an independent displayed pose per object, blend server corrections into it and derive roll from displacement. Smooth vertical motion over uneven surfaces. The guide and model must follow the same position. Discard old poses on removal, respawn or relight. Only the server can confirm a delivery or award points.

The reference client normally sends a sample every 260 ms. While charging or moving near loose objects it targets 110 ms. During a hold, send the time held and the chosen flare start so other players see the same animation. A release asks for a fresh sample as soon as possible. Use the release location and a sequence number. Apply the pulse on the final substep of the movement sweep, then clear the impulse once all nearby objects and players have been processed. Do not replay old taps after returning to a tab. On the server, a guest remains present for up to 2.4 seconds after their last sample unless they explicitly leave. Use a short grace period for intermittent connections. When the gap exceeds three seconds, account for the empty interval before applying the next live input. Keep the 13-second activity window for difficulty separate from presence.

Derive the empty-fire deadline from the last saved heat and time. Calculate the same result whether a visitor checks every minute or returns days later. A read-only welcome request must never write new activity. The first valid join after expiry creates the next numbered fire in a place picked by chance, never the one where the last fire started or went out. Compare revisions when committing that change. Carry over Previous and Best while resetting heat, jobs and team counters. Never accept a client-supplied duration, score or outcome.

### Implementation handoff

Deliver a runnable browser build, documented startup and deployment instructions, persistent state and repeatable tests. An independent implementation can choose another stack while preserving the game rules. Distinguish any simulated feature, untested device class or remaining scale limit from verified behavior.

In the reference project, `survival.ts` owns the shared clock, progression and fire history. `events.ts` handles incident resolution and object motion. `land.ts` defines the scenes, weather and group limits. `game.ts` handles the camera, input, practice and presentation. The server route at `/api/hearth` reads and commits one shared state, independently of local practice. Run the simulation suite from the project root with `node --experimental-strip-types --test tests/*.test.mjs`.

## 9. Acceptance scenarios

1. Open two guest sessions. Use distinct names, then duplicate names. Verify matching upright flames, separate labels and a shared age, pile and score. Repeat in quiet mode.
2. Steer while holding Fan. Release either thumb first, drag across the scenery, miss Fan, interrupt the app and return. Confirm no unintended navigation, stuck input or duplicate impulse.
3. Test pine, wet oak, hollow and resin. Watch one fracture from two clients. Remove a support and verify settled wood for a late arrival. Test Rush on both sides of three seconds and simultaneous arrivals at one seam.
4. Walk behind a cone, give it a timed push and redirect it with a teammate. Verify one delivery, one reward, team warmth and respawn. Repeat with a bottle moving outward. Let several hazards expire, verify diminished heat per split and restore full efficiency with a pinecone.
5. Rescue a forest coal after cooling on moss. Repeat while hot. Thaw a frozen log and flood the bed through excessive Fan. Charge a Blackstone slab along each axis. Verify that dinner changes points alone.
6. Check one solo visitor, two friends, five active players and a simulated crowd of 30. Remove most participants during overlapping jobs. Confirm pressure eases promptly and remaining tasks fit the smaller team.
7. Test a personal loss and rekindle without resetting shared time. Save a full pile just before ten seconds, then allow it to fail. Race two relight requests and verify one increment, one previous duration and an intact record.
8. Play for over ten minutes. Advance the clock through a whole scene cycle. Verify no forced ending. Open all ten practice scenes and confirm public state is unchanged.
9. Reproduce the 10:00 example. Check the last-player forecast, empty welcome countdown, arrival before expiry and expiry during a long absence. Refresh the welcome page repeatedly. Verify no extra reserve. Leave a smothering pile with four seconds left and check the earlier deadline.
10. Exercise phone portrait and landscape, tablet, keyboard, reduced motion and CPU fallback. Compare a 30-participant simulation with a separate real-device concurrency test before claiming live capacity.

### Motion and timing checks

- Simulate 30, 60 and 120 fps with irregular network samples. Look for continuous motion during gaps, bounded corrections, stable height and a fresh pose on respawn. A light stick input must never pull a resting cone backward.
- With sound off and controls hidden, follow the dip and release as the flame springs upright. Check the first and last eligible millisecond, an early and a late release, a short tap and a cancelled touch. Repeat with reduced motion and with lightweight rendering.
- Hold through a missed window. Confirm that the next flare starts at a different point in its cycle. Repeat with a fresh press. The thin arc on Fan must match the new window when the controls are visible.
- Check objects just inside and outside 0.68 m for taps and 0.96 m for full pushes. The release location determines the impulse even when the player is moving.
- Place a cone and bottle on opposite sides, a teammate nearby and another cone outside the radius. Check outward motion on both sides, no movement outside the circle, a single gentle teammate nudge and no repeated impulse when the server acknowledges the input.

### Reference balance check

The revision 7 automated solo test uses a movement limit of 3.2 m/s, quarter-second input samples and a lower Fan setting in the snow. The route that only worked the logs went cold at 3 min 21 s after 48 splits. A route that also delivered nine cones sustained 148 splits over the full 10 min 50 s test. These are deterministic examples for comparing tuning changes. Real visitors will move, choose and coordinate differently. The 30-player check exercises state and event limits in simulation. Shared play on 30 real devices still needs a load test.

The decisive playtest is whether a new player can spot their flame, read the next danger and make a useful choice before opening Help. After a few minutes, they should be able to tell a colleague how much time they left on the fire.
