Feature: Narrator manages access to characters
  As a narrator
  I want to remove and restore a character's access, or delete the character
  So that a leaked or misused User ID is shut out of my room and the right person keeps their character

  Each person has one User ID for all their rooms, and only they can change it. A narrator never sees, makes
  or replaces anyone's User ID; the menu of a character has no "New key".
  "Revoke access" shuts that User ID out of this room only: its devices leave the room, and the character and
  its sheet stay. "Restore access" ("Devolver acesso") lets the same User ID back in.
  "Delete character" removes the character and its sheet.
  Nothing changes until the narrator confirms, and every narrator in the room sees changes live.
  Access details and actions are for narrators only. For a player character the narrator sees
  "Joined <date>" ("Entrou em <data>"), when it was last online, "Online: N connections" and "No access";
  never when its User ID was made or changed.
  A narrator manages player characters' access, never other narrators'; the only actions on another
  narrator are "Make player" and "Remove narrator". The narrator who created the room can remove any other narrator, but no other narrator can
  remove them. Removing a narrator also makes every narrator link made before it stop working.
  There is no room lock: anyone with the room code can still join as a new character.

  Background:
    Given I am narrator "Rui", who created room "ABCD2345"
    And player character "Ana" is open in two tabs on her phone

  Scenario: Seeing a character's access
    Given "Ana" joined room "ABCD2345" on 19 December 2026
    When I open "Ana"
    Then I see "Joined" with the date 19 December 2026
    And I see when she was last online
    And I see "Online: 2 connections"
    And I see nothing about when her User ID was made or changed

  Scenario: The joined date in Portuguese
    Given the app language is Portuguese
    And "Ana" joined room "ABCD2345" on 19 December 2026
    When I open "Ana"
    Then I see "Entrou em" with the date 19 December 2026

  Scenario: A change of User ID is not visible to narrators
    Given "Ana" joined room "ABCD2345" on 19 December 2026
    When "Ana" changes her User ID today
    Then I still see "Joined" with the date 19 December 2026 for "Ana"
    And I see nothing that tells me she changed her User ID

  Scenario: The connection count follows the character live
    Given I am looking at the access of "Ana"
    When "Ana" closes one of the two tabs
    Then I see "Online: 1 connection"

  Scenario: Players see no access details and have no access actions
    Given I am player "Bruno" in room "ABCD2345"
    Then I see nothing about when "Ana" joined, when she was last online or how many connections she has
    And I have no "Revoke access", "Restore access", "Delete character" or "Remove narrator" for anyone

  Scenario: Narrators cannot give anyone a User ID
    When I open "Ana"
    Then I see "Revoke access" and "Delete character"
    And I see no "New key" or any other way to make a User ID for "Ana"

  Scenario: A narrator never sees a player's User ID
    When I open "Ana"
    Then her User ID is not shown anywhere on my screen

  Scenario: Revoking access
    When I choose "Revoke access" for "Ana"
    And I confirm
    Then both tabs playing "Ana" leave the room
    And they show "The narrator removed your access to this room."
    And "Ana" and her sheet stay in the room
    And I still see "Ana" among the characters, marked "No access"

  Scenario: A character without access cannot come back with the same User ID
    Given I revoked the access of "Ana"
    When the player opens room "ABCD2345" again on her phone
    Then she sees "The narrator removed your access to this room."
    And no new character is created in room "ABCD2345"

  Scenario: Revoking access shuts the User ID out of this room only
    Given "Ana" also plays in room "WXYZ6789" with the same User ID
    When I revoke the access of "Ana" in room "ABCD2345" and confirm
    Then her phone can still open room "WXYZ6789" as "Ana"

  Scenario: Restoring access
    Given I revoked the access of "Ana"
    When I choose "Restore access" for "Ana"
    And I confirm
    Then "Ana" is no longer marked "No access"
    And the player opening room "ABCD2345" with her User ID is "Ana" again, with her sheet
    And her User ID has not changed

  Scenario: Restore access in Portuguese
    Given the app language is Portuguese
    And I revoked the access of "Ana"
    When I open "Ana"
    Then I see "Devolver acesso"

  Scenario: Restore access is offered only to characters without access
    When I open "Ana"
    Then I do not see "Restore access"

  Scenario: A character without access still takes a player place
    Given room "ABCD2345" allows one more player
    And I revoked the access of "Ana"
    Then "Ana" still counts as a player of the room
    And only one more new player can join

  Scenario: Deleting a character
    When I choose "Delete character" for "Ana"
    And I confirm
    Then "Ana" and her sheet are removed from the room
    And every device playing "Ana" leaves the room with "The narrator removed you from the room."

  Scenario: A deleted character's User ID joins again as a new character
    Given I deleted character "Ana"
    When the player opens room "ABCD2345" again on her phone
    Then a new character "Ana" without a sheet joins room "ABCD2345"
    And she sees "Your character in this room was not found." next to the "Create my character sheet" button

  Scenario: Rolls of a deleted character stay in the room history
    Given "Ana" rolled earlier in the session
    When I delete character "Ana"
    Then her earlier rolls still show in "Room rolls" with the name "Ana"

  Scenario Outline: Actions ask first
    Given narrator "Bia" is also in room "ABCD2345"
    And <state>
    When I choose "<action>" for "<member>"
    And I cancel
    Then nothing changes for "<member>"

    Examples:
      | state                               | action           | member |
      | "Ana" has access                    | Revoke access    | Ana    |
      | I revoked the access of "Ana"       | Restore access   | Ana    |
      | "Ana" has access                    | Delete character | Ana    |
      | "Bia" is open on her phone          | Remove narrator  | Bia    |

  Scenario Outline: Other narrators see access changes live
    Given narrator "Bia" is also in room "ABCD2345"
    And <state>
    When I <action> "Ana" and confirm
    Then "Bia" sees <result> without reloading

    Examples:
      | state                          | action                   | result                           |
      | "Ana" has access               | revoke the access of     | that "Ana" is marked "No access" |
      | I revoked the access of "Ana"  | restore the access of    | that "Ana" has access again      |
      | "Ana" has access               | delete character         | that "Ana" is gone               |

  Scenario: Removing another narrator
    Given narrator "Bia" is also in room "ABCD2345"
    When I choose "Remove narrator" for "Bia"
    And I confirm
    Then "Bia" is removed from the room
    And every device of "Bia" leaves the room with "The narrator removed you from the room."

  Scenario: A removed narrator cannot come back with an earlier narrator link
    Given narrator "Bia" is also in room "ABCD2345"
    And "Bia" made a narrator link earlier and kept it
    When I remove narrator "Bia"
    And "Bia" opens the narrator link she kept
    Then she sees "To join as narrator, use the narrator link another narrator of this room made."
    And no new narrator is created

  Scenario: A narrator link made after the removal works
    Given I removed narrator "Bia"
    When I make a new narrator link and "Caio" opens it
    Then "Caio" joins room "ABCD2345" as narrator

  Scenario: Other narrators cannot remove the room's creator
    Given narrator "Bia" is also in room "ABCD2345"
    When "Bia" looks at narrator "Rui"
    Then "Bia" has no "Remove narrator" for "Rui"
    And "Rui" stays in the room

  Scenario: A narrator who is not the creator can remove another such narrator
    Given narrators "Bia" and "Caio" are also in room "ABCD2345"
    When "Bia" removes narrator "Caio" and confirms
    Then "Caio" is removed from the room

  Scenario: The creator keeps the protection after recovering on a new device
    Given narrator "Bia" is also in room "ABCD2345"
    And I recovered "Rui" on a new phone by entering my User ID
    Then "Bia" still has no "Remove narrator" for "Rui"
    And my old phone stays in the room as "Rui"

  Scenario: The creator who opens a narrator link is still the creator
    Given narrator "Bia" is also in room "ABCD2345"
    And this device holds my User ID
    When I open a narrator link of room "ABCD2345" made by "Bia"
    Then I am in room "ABCD2345" as "Rui", the creator
    And no new narrator is created
    And "Bia" still has no "Remove narrator" for "Rui"

  Scenario: A creator who comes back through a narrator link without their User ID is not protected
    Given narrator "Bia" is also in room "ABCD2345"
    And I lost my phone and the User ID I wrote down
    When I join room "ABCD2345" through a narrator link made by "Bia" as "Rui" on a new phone
    Then I am a new narrator "Rui" in the room
    And "Bia" has "Remove narrator" for the new "Rui"
    And the old entry of "Rui" is still listed and nobody can remove it

  Scenario: Removing an abandoned narrator frees a narrator place
    Given room "ABCD2345" has as many narrators as it allows, including "Bia" who lost her User ID
    When I remove narrator "Bia"
    Then a new narrator can join room "ABCD2345" through a narrator link

  Scenario: A narrator cannot remove themselves or manage other narrators' access
    Given narrator "Bia" is also in room "ABCD2345"
    Then I have no "Remove narrator" for myself
    And I have no "Revoke access" or "Restore access" for "Bia"
    And I see no joined date, last online or connection count for "Bia"

  Scenario: Access changes by a narrator are slowed down, but only for that narrator
    Given I am narrator "Rui" in room "ABCD2345" with player "Ana"
    And I revoked or restored access 10 times in the last minute
    When I revoke the access of "Ana" again
    Then I see "Too many actions. Wait a moment." ("Muitas ações seguidas. Espere um pouco.")
    And "Ana" can still change her own User ID

  Scenario Outline: Changing a member's role
    Given "Bia" is a <before> in room "ABCD2345"
    When I choose "<action>" for "Bia" and confirm
    Then "Bia" is a <after> on every device, without joining again

    Examples:
      | before   | action        | after    |
      | player   | Make narrator | narrator |
      | narrator | Make player   | player   |

  Scenario: A player made narrator keeps the sheet for later
    Given "Ana" has a sheet and I made her a narrator
    When I make "Ana" a player again
    Then "Ana" has the same sheet

  Scenario: Who cannot change roles
    Then a player cannot change any role, not even their own
    And I cannot change my own role
    And no other narrator can change the role of the room's creator

  Scenario: A narrator made a player cannot use an earlier narrator link
    Given narrator "Bia" kept a narrator link and I made her a player
    When "Bia" opens that link with a new User ID
    Then no new narrator is created
