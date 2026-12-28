# Civ Transport Game --- Progression, Decisions & Open Questions

**Status:** Living decision log and design backlog.

## 1. Decisions and directions established so far

  -----------------------------------------------------------------------
  Area                                Current direction
  ----------------------------------- -----------------------------------
  Overall concept                     Transport company operating within
                                      an independently developing
                                      civilisation

  Initial scope                       One player, one civilisation; no
                                      rival companies or rival
                                      civilisations initially

  Time                                Continuous, pausable real-time;
                                      earlier working estimate was about
                                      five real minutes per game year

  Player construction                 Instantaneous; costs money

  Player income                       Earned through completed transport
                                      deliveries

  Vehicles                            Individually visible; player buys
                                      and assigns them

  Initial vehicle example             Donkey

  Map                                 Hexagonal tiles with up to six
                                      connections per tile

  Road construction                   Select entry and exit sides of a
                                      hexagon

  Terrain                             Persistent properties; no seasonal
                                      changes

  Mountain terrain                    Snow remains year-round

  Mud and marsh terrain               Difficult year-round

  Early transport                     Must be enjoyable in its own right,
                                      not merely a stage to rush through

  Technology                          Expands transport options; older
                                      modes retain useful niches

  City priorities                     Cities independently decide what to
                                      build

  City construction                   Uses city wealth, occupies physical
                                      space and takes time

  Player support for construction     Delivering requested materials can
                                      accelerate city projects

  Food supply                         Hybrid local production and imports

  Food resilience                     Two months earned per uninterrupted
                                      surplus year; cap can be increased
                                      by technology

  New settlements                     Established independently by the
                                      civilisation

  City simulation                     City-level economic simulation, not
                                      citizen-by-citizen AI
  -----------------------------------------------------------------------

## 2. Core progression principle

The early game should be as rich and enjoyable as the late game.

Do not make progress a simple ladder where each new vehicle is strictly
better than the last. Each transport mode should have its own strengths,
limitations and suitable terrain.

Examples: - Donkeys: flexible, low capacity, useful on narrow and steep
paths. - Ox or horse carts: greater capacity, but need wider roads and
suitable gradients. - Railways: high capacity and speed, but require
dedicated infrastructure and suitable alignments. - Ships: potentially
efficient for bulk transport, but dependent on navigable waterways and
ports.

## 3. Technology progression

There are two distinct technology tracks: - Civilisation technology,
researched independently by the AI. - Player transport technology,
covering roads, bridges, vehicles, railways, canals, tunnels, logistics
and related capabilities.

The player may be able to sponsor a civilisation technology to
accelerate research at a financial cost. This is a proposed mechanic,
not yet fully specified.

## 4. Global success

The broader objective should be civilisation-wide prosperity, not merely
player wealth.

Possible measures: - Average citizen wealth. - Access to essential
goods. - Population and settlement growth. - Technological
development. - Connectivity. - Peace and security. - Potentially a space
programme in a late-game scenario.

The player may be financially successful while the wider civilisation
remains poor, so company profit and civilisation prosperity should be
distinct measures.

## 5. Military and security

The player does not command armies. They can transport military supplies
such as food, horses, iron, weapons, fuel, steel and machinery.

The civilisation acts independently. Military demand can create
transport opportunities. The approved initial direction is optional rebel encampments rather than rival civilisations. The detailed [conflict and civic defence design](09_rebel_conflict_and_civic_defence.md) records Peaceful/Conflict new-game modes, physical scouting/reporting and independent infantry supply/defence/repair/counterattacks as milestone 09. First units are based on the original runner transporter artwork. No gameplay implementation or numerical balance approval is implied.

## 6. Questions to resolve next

### Delivery economy

-   Are deliveries driven by contracts, standing vehicle instructions,
    or a combination?
-   Does a vehicle collect whatever cargo is available or a specified
    cargo?
-   How is payment determined?
-   Is payment based on quantity, cargo value, distance, urgency or a
    combination?

### Vehicle control

-   Does the player specify only origin and destination, with automatic
    route-finding?
-   Can the player set waypoints?
-   Can a vehicle visit multiple stops?
-   How are loading limits and partial loads handled?

### Map and infrastructure

-   How are connections represented at the boundaries between hexes?
-   Can a tile have several independent road paths?
-   How do bridges and difficult terrain affect construction cost?
-   How do private roads connect to public roads?

### City and economy

-   What determines local food production?
-   What determines city wealth from population?
-   Are cargo types weighted differently for economic contribution?
-   Can the player establish private industries?
-   How does the AI choose construction projects?

### Scope and prototyping

-   What is the smallest playable scenario that demonstrates the core
    loop?
-   Which vehicle, cargo type, terrain types and city behaviours are
    essential for the first prototype?
-   How many visible vehicles can be simulated before performance
    becomes a concern?

## 7. Endurance and delivery economics (2026-12-24)

[Owner-directed design extension](05_transport_endurance_and_delivery_economics.md): speed, endurance, useful distance, cargo-specific urgency/time sensitivity and operating costs distinguish transport technologies. The delivery payment direction is settled qualitatively; formulas/rates and maintenance design are experimental. Stamina evolves into mechanical condition/reliability in later eras; servicing rather than passive rest restores mechanical condition. No breakdown mechanics or era unlocks are approved by this note. The original questions about contracts, waypoints and broader city economy remain open.

## 8. Waterways, discovery and progression (2026-12-26)

See the [owner-directed waterways and exploration extension](06_waterways_and_exploration.md) for the new requirements on branching rivers, lakes and seas, freshwater city eligibility, legal river crossings, mixed-cargo barge transport, persistent fog of war and population-funded expeditions. The [longer-term development roadmap](07_development_roadmap.md) records proposed milestones 09–17; mechanical reliability remains gated in 14a, not the next task after exploration. These future milestones are not implementation authorisation.

## 9. Optional conflict and revised roadmap (2026-12-28)

After the accepted regional map improvements, the owner approved authoring 09a–09g for rebel camps and city defence. Existing separate civilisation/player technology tracks remain intact and technology/research is now the next strategic milestone (10), followed by industry chains (11). Maritime (12), city specialisation and advanced infrastructure (13a/13b), mechanical transport (14), prosperity (15), optional later security expansions (16), and modern transport (17) remain gated as recorded in the [updated roadmap](07_development_roadmap.md). No gameplay work is authorised by the design-only update.
