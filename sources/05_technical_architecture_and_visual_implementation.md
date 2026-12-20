# Technical Architecture & Visual Implementation

## Civ Transport Game

**Document type:** Technical design proposal\
**Status:** Initial recommendation -- subject to prototyping

------------------------------------------------------------------------

## 1. Overview

The game will be developed as a 2D game with an illustrated,
three-dimensional appearance.

The world will be constructed using a hexagonal grid. Each hexagon
represents a piece of terrain, but the visual presentation will go
beyond conventional flat hexagonal tiles.

Terrain will have depth, elevation and detail. Roads will appear as
small winding paths across the landscape, rather than simply straight
lines connecting the edges of adjacent hexagons.

Individual transport vehicles, initially donkeys, will be represented by
very small animated sprites travelling along these roads.

The intention is to create a miniature living world: a landscape that
can be explored and developed, with visible transport activity
connecting settlements and industries.

The technical architecture should prioritise separating the underlying
simulation from its visual presentation.

## 2. Recommended Technology Stack

The current recommendation is Godot 4 with C#.

  Component            Technology
  -------------------- -----------------------------------
  Game engine          Godot 4
  Primary language     C#
  Hexagonal grid       Custom axial coordinate system
  Hex grid utilities   HexMath or custom implementation
  Terrain rendering    Godot 2D rendering
  Terrain artwork      Layered sprites and textures
  Road rendering       Custom curves and sprite overlays
  Vehicle animation    Sprite2D
  Pathfinding          A\*
  Simulation           Independent C# classes
  Save games           JSON initially
  Version control      Git

### Why Godot?

Godot provides a good balance of functionality and development
simplicity.

It provides: - 2D rendering and sprite animation. - Camera controls,
zooming and panning. - Input handling and user interface components. -
Tilemap functionality. - Animation systems. - C# integration. - An
open-source development environment.

Unity is a viable alternative, particularly because of its mature
hexagonal tilemap support, but Godot is the preferred starting point.

The game does not require a full 3D engine to achieve the intended
visual appearance.

## 3. The Hexagonal World

The underlying world will use a hexagonal grid.

Each hexagon represents a discrete location in the world and contains
information about its terrain, elevation, resources and infrastructure.

Internally, hexagons should use axial coordinates, represented by two
integer values:

-   q
-   r

This provides a straightforward way to calculate neighbouring hexagons,
distances and directions.

Each hexagon has six possible neighbours.

The grid should be responsible for logical world relationships, not for
determining exactly how terrain and roads are drawn.

### Hexagon data

A hexagon may contain: - Terrain type. - Elevation. - Resource
deposits. - Vegetation. - City or building occupancy. - Road
connections. - Other infrastructure. - Movement restrictions.

The logical grid should remain independent of the visual artwork.

## 4. Visual Presentation

The intended presentation is 2D with an isometric-inspired or oblique
three-dimensional appearance.

This is not intended to be a conventional flat strategy game where every
hexagon is a simple coloured tile.

Instead, the landscape should have visual depth.

Examples include: - Mountains with visible slopes and peaks. - Forests
with individual trees. - Hills with varying elevation. - Rivers with
visible banks. - Small settlements with buildings. - Roads winding
through the landscape.

The visual appearance should communicate terrain and geography without
requiring a full 3D environment.

### Layered rendering

Terrain should be constructed using separate visual layers:

1.  Base terrain: grass, rock, sand, water.
2.  Terrain features: mountains, trees, hills and other objects.
3.  Infrastructure: roads, bridges and other transport facilities.
4.  Vehicles: animated donkeys and later other transport types.
5.  Effects: shadows, dust and small environmental details.

This approach allows individual elements to change without replacing the
entire hexagon's artwork.

For example, constructing a road through a mountain should not require
replacing the mountain artwork.

### Camera

The camera should support: - Panning across the world. - Zooming in and
out. - Smooth movement. - Selecting individual hexagons. - Maintaining a
consistent visual perspective.

The game should be designed to look good at both a close zoom level,
where individual donkeys can be observed, and a distant zoom level,
where the wider transport network becomes visible.

## 5. Road System

Roads are a particularly important part of the game's technical
architecture.

The logical road network and the visual road representation should be
separate.

### Logical connections

Each hexagon has six possible road connections.

A road is defined by the connections between neighbouring hexagons.

For example, a road may enter a hexagon from the western edge and leave
through the eastern edge.

The logical representation does not need to know whether the road is
visually straight or winding.

A six-bit integer or equivalent flags-based representation could store
the six possible connections.

Road connections between neighbouring hexagons must always agree.

If one hexagon has a road connection leading east, the adjacent hexagon
must have the corresponding western connection.

### Visual roads

Roads should be drawn as small paths across the terrain.

The visual path is determined by the entry and exit connections, but its
shape is influenced by the terrain.

  Terrain     Road appearance
  ----------- ----------------------------------
  Plains      Relatively straight path
  Mountains   Winding path around slopes
  Forest      Path weaving between trees
  Hills       Curving path following contours
  River       Road connecting through a bridge

Bezier curves or a series of waypoints could be used to represent the
visual road path.

The system should allow different visual paths to be selected or
generated for different terrain and connection combinations.

Importantly, the visual path must remain consistent with the logical
road connections.

### Road construction

Road construction is intended to be instantaneous and cost money.

The player selects the entry and exit connections for a hexagon and
purchases the road.

The game then updates the logical network and its visual representation.

The system should support: - Straight roads. - Bends. - Three-way
junctions. - Four-way junctions. - Six-way junctions. - Different road
surfaces and qualities. - Bridges and other infrastructure.

The network should be designed so that other transport infrastructure,
such as railways and canals, can potentially be introduced later.

## 6. Vehicle Representation and Movement

Vehicles should be independent simulation objects with separate visual
representations.

The initial vehicle type will be the donkey.

The donkey should be deliberately small relative to the world.

An initial target would be approximately 6×6 or 8×8 pixels, depending on
the final artwork and display resolution.

The intention is for vehicles to appear as small moving details within a
much larger illustrated landscape.

### Vehicle simulation

A donkey should have its own simulation data: - Unique identifier. -
Current position. - Current road connection. - Assigned origin. -
Assigned destination. - Cargo. - Movement speed. - Current route. -
Current activity or state.

The simulation should determine where the donkey is and what it is
doing.

Godot should be responsible for displaying and animating it.

### Vehicle animation

The visual representation should use small sprite animations.

Potential features include: - Walking animation. - Directional
orientation. - Small shadow. - Slight movement or bobbing while
walking. - Optional dust effects.

The animation should follow the actual visual road path rather than
simply moving in straight lines between hexagon centres.

This will allow donkeys to appear to walk naturally along winding
mountain roads and other terrain.

### Vehicle ownership and instructions

Players should be able to purchase additional donkeys and assign
instructions to individual vehicles.

The vehicle system should be extensible to support carts, boats and
other transport types.

Different vehicles may have different movement speeds, cargo capacities
and terrain restrictions.

## 7. Pathfinding

The transport network should be represented as a graph.

The hexagonal world provides the underlying locations, while the road
network determines which locations can be travelled between.

A\* pathfinding is a suitable starting point.

The pathfinding system should: - Identify valid routes between
destinations. - Respect road connectivity. - Account for vehicle
restrictions. - Allow different movement costs. - Return a sequence of
waypoints for the vehicle to follow.

Movement costs could eventually account for: - Terrain. - Road
quality. - Elevation. - Vehicle type. - Bridges and other
infrastructure.

Routes should be calculated when instructions are issued or when the
network changes, rather than recalculated continuously.

## 8. Simulation Architecture

The simulation should be independent of Godot's rendering system.

This is an important architectural decision.

The game should not rely on visual objects to determine the underlying
economic or transport state.

For example, a donkey should exist as a C# simulation object whether or
not its sprite is currently visible on screen.

### Suggested systems

**World system** - Hexagonal grid. - Terrain. - Elevation. -
Resources. - Buildings.

**Transport system** - Road connections. - Road properties. - Route
planning. - Infrastructure restrictions.

**Vehicle system** - Vehicle ownership. - Instructions. - Movement. -
Cargo. - Deliveries.

**Civilisation system** - Cities. - Population. - Industries. -
Production. - Consumption. - Growth.

**Economy system** - Player money. - Construction costs. - Delivery
payments. - Resource values. - Economic progression.

**Progression system** - Technologies. - New transport types. - New
infrastructure. - New industries. - New eras.

### Simulation timing

The simulation should use a fixed timestep independent of rendering.

Rendering can run at the display's frame rate, while simulation updates
happen at a controlled interval.

This allows: - Pausing. - Accelerating time. - Consistent simulation
behaviour. - Saving and loading. - Efficient processing of large numbers
of vehicles.

Different simulation systems may update at different frequencies.

For example, vehicle movement may update frequently, while city economic
calculations may happen periodically.

## 9. Performance Considerations

The game should be designed to accommodate a potentially large world and
many vehicles.

Performance should be considered from the beginning, but premature
optimisation should be avoided.

Potential optimisations include: - Only rendering visible terrain. -
Separating simulation state from visual objects. - Updating economic
systems periodically. - Caching routes. - Recalculating routes only when
necessary. - Avoiding unnecessary updates to distant or inactive
objects. - Using efficient data structures for the hex grid.

The initial implementation should prioritise correctness and simplicity.

Performance improvements can be introduced as the scale of the game
becomes clearer.

## 10. Development Roadmap

Development should proceed through small prototypes that validate the
central gameplay before introducing the complete civilisation
simulation.

### Phase 1: Hexagonal world

-   Generate a hexagonal map.
-   Assign terrain types.
-   Implement camera panning and zooming.
-   Allow selection of individual hexagons.
-   Display terrain information.

**Objective:** Establish the underlying world and camera.

### Phase 2: Roads

-   Select entry and exit directions.
-   Construct roads instantaneously.
-   Implement road connectivity.
-   Draw roads across individual hexagons.
-   Introduce different road shapes for different terrain types.
-   Display junctions correctly.

**Objective:** Prove that the road network works both logically and
visually.

### Phase 3: Donkey transport

-   Purchase a donkey.
-   Assign an origin and destination.
-   Calculate a valid route.
-   Animate the donkey along the roads.
-   Introduce cargo.
-   Complete deliveries.
-   Credit the player with payment.

**Objective:** Prove the central transport gameplay loop.

### Phase 4: Living civilisation

-   Introduce a small number of settlements.
-   Add basic resources.
-   Introduce production and consumption.
-   Implement supply and demand.
-   Allow settlements to grow independently.
-   Connect transport activity to settlement wealth.

**Objective:** Demonstrate the relationship between transport and
civilisation development.

### Phase 5: Progression

-   Introduce additional vehicles.
-   Add new industries.
-   Introduce technologies.
-   Expand infrastructure options.
-   Introduce new eras.

**Objective:** Establish the foundations for long-term gameplay.

## 11. Important Architectural Principles

The following principles should guide implementation:

1.  **Simulation before presentation:** Game rules and economic systems
    should not depend on rendered objects.
2.  **Logical roads versus visual roads:** Road connectivity is
    determined by the hexagonal grid, while the appearance of roads is
    determined by terrain and artwork.
3.  **Vehicles are individual entities:** Each donkey has its own
    instructions, position, cargo and movement state.
4.  **Extensible transport:** The road and vehicle architecture should
    accommodate future transport types.
5.  **Data-driven world:** Terrain, buildings, vehicles and industries
    should use data definitions wherever practical.
6.  **Simple initial implementation:** Avoid unnecessary complexity
    until the gameplay requires it.
7.  **Visual consistency:** The world should retain its miniature
    illustrated appearance at different camera zoom levels.

## 12. Initial Technical Recommendation

The recommended starting point is Godot 4 with C#.

The first prototype should concentrate on three things:

1.  A hexagonal landscape with visually interesting terrain.
2.  A road system that supports winding paths through individual
    hexagons.
3.  A tiny animated donkey travelling along those roads.

The prototype should not initially include a complex civilisation,
technology tree or extensive economic simulation.

The central question to answer is whether building a transport network
and watching individual vehicles travel through a miniature world is
enjoyable.

If that experience works, the remaining systems can be developed around
it.

------------------------------------------------------------------------

**End of document**