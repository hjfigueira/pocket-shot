Feature: One User ID in every room
  As a player or narrator who joins more than one room
  I want one User ID that opens all my rooms
  So that I keep one ID safe instead of one per room, and nobody but me can replace it

  This device holds one User ID and uses it for every room it joins, as player or narrator.
  A User ID has at most one character in a room, player or narrator, never both.
  A User ID the room does not know joins it as a new character; a new player has no sheet until they press
  "Create my character sheet" (see "Create my character sheet").
  When a room this device had in Recent rooms does not know its User ID, the room says
  "Your character in this room was not found." ("Seu personagem nesta sala não foi encontrado.").
  Devices that kept one key per room from before move each room to the device's User ID the next time
  that room is opened. Nobody is logged out; the "Your User ID" screen shows once with the text
  "Your User ID is now the same in every room. Write it down. The IDs you wrote down for single rooms stop
  working as each room moves."
  ("Agora seu ID do usuário é o mesmo em todas as salas. Anote. Os IDs que você anotou para cada sala deixam
  de funcionar conforme cada sala muda.")
  Tabs opened before this change keep working until they are reloaded.
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"
    And a room "WXYZ6789" with narrator "Bia"

  Scenario: The same User ID enters every room
    Given this device plays "Ana" in room "ABCD2345"
    When I join room "WXYZ6789" as a new player named "Ana"
    Then I am in room "WXYZ6789" as "Ana"
    And "My User ID" shows the same User ID in both rooms

  Scenario: The same User ID can be a player in one room and a narrator in another
    Given this device plays "Ana" in room "ABCD2345"
    When I create room "MNPQ2345" as narrator "Ana"
    Then I am narrator "Ana" of room "MNPQ2345"
    And opening room "ABCD2345" later still enters as player "Ana"

  Scenario: Coming back to a room is an ordinary return
    Given this device plays "Ana" in room "ABCD2345"
    When I open room "ABCD2345" from Recent rooms
    Then I am in room "ABCD2345" as "Ana" with her sheet
    And I see no notice

  Scenario: A player who opens a narrator link stays a player
    Given this device plays "Ana" in room "ABCD2345"
    When I open a narrator link of room "ABCD2345" made by "Rui"
    Then I am in room "ABCD2345" as player "Ana"
    And no narrator is created

  Scenario: A narrator who joins with "Player" chosen stays a narrator
    Given this device is narrator "Rui" in room "ABCD2345"
    When I choose "Player" on the home page, type the room code "ABCD2345" and press "Join"
    Then I am in room "ABCD2345" as narrator "Rui"
    And "I am" shows "Narrator"
    And no player is created

  Scenario: A narrator who opens the narrator link again is the same narrator
    Given this device is narrator "Caio" in room "ABCD2345", not its creator
    When I open a narrator link of room "ABCD2345" made by "Rui"
    Then I am in room "ABCD2345" as narrator "Caio"
    And no new narrator is created

  Scenario: A room in Recent rooms that no longer knows my character
    Given this device played "Ana" in room "ABCD2345"
    And narrator "Rui" deleted character "Ana" while this device was closed
    When I open room "ABCD2345" from Recent rooms
    Then a new character "Ana" without a sheet joins room "ABCD2345"
    And I see "Your character in this room was not found." next to the "Create my character sheet" button

  Scenario: The not-found notice in Portuguese
    Given the app language is Portuguese
    And this device played "Ana" in room "ABCD2345" and "Ana" was deleted there
    When I open room "ABCD2345" from Recent rooms
    Then I see "Seu personagem nesta sala não foi encontrado."

  Scenario: A room joined for the first time shows no notice
    Given this device has never joined room "WXYZ6789"
    When I join room "WXYZ6789" as a new player named "Ana"
    Then I do not see "Your character in this room was not found."

  Scenario: Every room a person joins needs only its code on a new device
    Given "Ana" plays in rooms "ABCD2345" and "WXYZ6789" with one User ID
    And a phone that has never opened the app
    When I enter her User ID for room "ABCD2345"
    And I then join room "WXYZ6789" with its code only
    Then I am "Ana" in both rooms with her sheets

  Scenario: Saved per-room keys move one room at a time without logging anyone out
    Given this device kept one key per room for "Ana" in "ABCD2345" and in "WXYZ6789", from before this change
    When I open room "ABCD2345"
    Then I am in room "ABCD2345" as "Ana" with her sheet
    And room "ABCD2345" now uses this device's User ID
    When I later open room "WXYZ6789"
    Then I am in room "WXYZ6789" as "Ana" with her sheet
    And room "WXYZ6789" now uses the same User ID

  Scenario: The first room that moves shows the User ID once
    Given this device kept one key per room for "Ana" in "ABCD2345" and in "WXYZ6789", from before this change
    When I open room "ABCD2345"
    Then I see the "Your User ID" screen with this device's User ID
    And it says "Your User ID is now the same in every room. Write it down. The IDs you wrote down for single rooms stop working as each room moves."
    When I close it and later open room "WXYZ6789"
    Then I do not see the "Your User ID" screen

  Scenario: The move text in Portuguese
    Given the app language is Portuguese
    And this device kept one key per room for "Ana" in "ABCD2345", from before this change
    When I open room "ABCD2345"
    Then the "Seu ID do usuário" screen says "Agora seu ID do usuário é o mesmo em todas as salas. Anote. Os IDs que você anotou para cada sala deixam de funcionar conforme cada sala muda."

  Scenario Outline: A written-down per-room key no longer finds the character once its room moved
    Given I wrote down the <kind> key of "Ana" for room "ABCD2345" before this change
    And room "ABCD2345" moved to my device's User ID
    When I enter the key I wrote down for room "ABCD2345" on another phone
    Then <outcome>
    And "Ana" and her sheet stay in the room

    Examples:
      | kind        | outcome                                                                                   |
      | older       | I see "This key is no longer valid." and no new character is created                      |
      | last-build  | I join as a new character without a sheet and see "Your character in this room was not found." |

  Scenario: Another device still on the old per-room key after the room moved
    Given "Ana" was open on my phone and my tablet with the same per-room key, from before this change
    And room "ABCD2345" moved to my phone's User ID
    When I open room "ABCD2345" on my tablet
    Then my tablet joins room "ABCD2345" as a new character without a sheet
    And it shows "Your character in this room was not found."
    And "Ana" and her sheet stay in the room
    And typing my phone's User ID on the tablet gets "Ana" back

  Scenario: Someone still connected with the old per-room key when the room moves
    Given "Mallory" made a character in room "ABCD2345" with a per-room key and is still connected with it
    And "Mallory" sent me an old recovery link with that key
    When I open the link and press "Join"
    Then that character now uses this device's User ID
    And the connection of "Mallory" is closed with "This key is no longer valid."
    And "Mallory" cannot change my User ID, in that room or any other

  Scenario: A room where this device's User ID already has a character keeps its old key
    Given this device kept two keys for room "ABCD2345" from before this change: player "Ana" and narrator "Lia"
    And I opened room "ABCD2345" as narrator "Lia", so "Lia" moved to this device's User ID
    When I open room "ABCD2345" as player "Ana"
    Then I am in room "ABCD2345" as "Ana" with her sheet
    And I see no error
    And opening room "ABCD2345" as player later still enters as "Ana"

  Scenario: An old per-room key typed in the home field moves that room
    Given I wrote down the key of "Ana" for room "ABCD2345" before User IDs looked like "3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47"
    And this device plays "Bruno" in room "WXYZ6789"
    When I enter that key for room "ABCD2345"
    Then I am in room "ABCD2345" as "Ana" with her sheet
    And room "ABCD2345" now uses this device's User ID
    And opening room "WXYZ6789" later still enters as "Bruno"

  Scenario: A tab opened before this change keeps playing
    Given "Ana" is open in a tab that was loaded before this change was released
    When the app is updated and the tab reconnects
    Then the tab is still in room "ABCD2345" as "Ana"

  Scenario: A tab opened before this change whose key no longer works makes no new character
    Given a tab loaded before this change was released keeps a key of "Ana" for room "ABCD2345"
    And that key no longer works
    When the tab joins room "ABCD2345"
    Then it shows "This key is no longer valid."
    And no new character is created in room "ABCD2345"

  Scenario: "New key" in a tab opened before this change changes the User ID everywhere
    Given "Ana" is open in a tab loaded before this change was released
    When I choose "New key" in that tab and confirm
    Then my User ID changes in every room of "Ana", as with "Change my User ID"

  Scenario: A narrator's "New key" in a tab opened before this change is refused
    Given narrator "Rui" has room "ABCD2345" open in a tab loaded before this change was released
    And "Ana" plays in room "ABCD2345"
    When "Rui" chooses "New key" for "Ana" in that tab and confirms
    Then "Rui" sees "Not allowed."
    And the User ID of "Ana" still works
