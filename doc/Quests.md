# Quests

The TooAngel AI provides Quests which solvable by other players. Solving a
quest brings reputation and sometimes resources, too. With increasing reputation
the difficulty level of the quests increases, from build some constructionSites
up to 'Room xyz needs to have an unclaimed controller in tick ...'

The reputation of the players is public visible and gives an indicator how
advanced other players are. And hopefully it brings even more fun
playing against the TooAngel bot on a private server.

And most important, the best way I could come up with to handle interaction
of the TooAngel AI instances.

The reputation weights other players, e.g. players with high
reputation can pass through reserved or controlled rooms without punishment.
Other players can send quests to the TooAngel AI, which they solved.

For communication see: [API](API.md)


Quests can be:
 - `buildcs` Build all construction sites in the given room
 - **tbd** Write your (or my) name with roads (or walls or creeps) in a specific room
 - **tbd** Bring `resource` to room
 - **tbd** Send `resource` via terminal to room
 - **tbd** Get `resource` via creep from room
 - **tbd** Defend specific room for some time
 - **tbd** Defend your room
 - **tbd** Attack my (or someone else) room
 - **tbd** Sign controller in room with `[username] smells funny`
 - **tbd** Dismantle structure `id` in room
 - **tbd** Solving math problems: Send a creep to a room and `say` math problems and the other creep need to `say` the solution
 - **tbd** Send a creep with random `BODYPARTS` to a room
 - ...

If necessary the `Quester` creep will watch the progress and needs to stay alive.

## Flow of a quest

1. A player applies via terminal transfer, see [API](API.md).
2. The quest gets the closest known room without owner and reservation, at most
   `config.quests.maxDistanceToPlayer` rooms away from the player and
   `config.quests.maxDistanceToOrigin` rooms away from our room. Without such a
   room there is no response and no quest.
3. The room, the type and the end of the quest are sent to the player and a
   `quester` is spawned. It finds its quest by `creep.memory.questId`.
4. After the end the `quester` has `config.quests.timeToJudge` ticks to check
   the result. `buildcs` is won when the room has no construction sites and at
   least 3 roads.
5. If the quest is won the reputation is increased by 100 and the player gets a
   message.

Next level:
To introduce the bidirectional collaboration a Quest will send, to give
a Quest back to our AI. After that both sides are able to send Quests to each other.

To avoid misuse, requesting Quests will cost reputation. The requestable
quest types depend on the reputation level.
