Feature: Narrator manages access to characters
  As a narrator
  I want to revoke a character's key, give it a new one, or delete the character
  So that a leaked or lost key can be replaced and the right person keeps their character

  Each character has exactly one key. Revoking access locks everyone out of the character
  but keeps the character and its sheet; deleting the character removes it and its sheet.
  "Delete character" replaces the old "Remove from room".
  Nothing changes until the narrator confirms, and every narrator in the room sees changes live.
  Access details and actions are for narrators only. A narrator manages player characters' keys,
  never other narrators' keys; the only action on another narrator is "Remove narrator".
  The narrator who created the room can remove any other narrator, but no other narrator can remove them.
  Removing a narrator also makes every narrator link made before it stop working.
  A key the narrator gives works once: when the player opens it, they get their own new key.
  There is no room lock: anyone with the room code can still join as a new character.

  Background:
    Given I am narrator "Rui", who created room "ABCD2345"
    And player character "Ana" is open in two tabs on her phone

  Scenario: Seeing a character's access
    Given the key of "Ana" was created on 19 December 2026
    When I open "Ana"
    Then I see that her key was created on 19 December 2026
    And I see when she was last online
    And I see "Online: 2 connections"

  Scenario: The connection count follows the character live
    Given I am looking at the access of "Ana"
    When "Ana" closes one of the two tabs
    Then I see "Online: 1 connection"

  Scenario: Characters from before recovery keys show when they joined as their key date
    Given player character "Bruno" joined on 2 November 2026, before recovery keys existed
    When I open "Bruno"
    Then I see that his key was created on 2 November 2026

  Scenario: Players see no access details and have no access actions
    Given I am player "Bruno" in room "ABCD2345"
    Then I see nothing about when the key of "Ana" was created, when she was last online or how many connections she has
    And I have no "Revoke access", "New key", "Delete character" or "Remove narrator" for anyone

  Scenario: Revoking access
    When I choose "Revoke access" for "Ana"
    And I confirm
    Then both tabs playing "Ana" leave the room
    And they show "This key is no longer valid." with a "Join as a new character" button
    And her printed key stops working
    And "Ana" and her sheet stay in the room
    And I still see "Ana" among the characters, marked "no access"

  Scenario: A character without access still takes a player place
    Given room "ABCD2345" allows one more player
    And I revoked the access of "Ana"
    Then "Ana" still counts as a player of the room
    And only one more new player can join

  Scenario: Giving a character a new key
    When I choose "New key" for "Ana"
    And I confirm
    Then her old key stops working everywhere
    And both tabs playing "Ana" leave the room with "This key is no longer valid."
    And I see a QR code and a link that open room "ABCD2345" as "Ana"
    And the screen says the key works once and the player gets their own key when they open it
    And I can show, share or print it
    When the player scans the new QR code
    Then they are in the room as "Ana" with her sheet
    And they see their own "Your recovery key" screen with a new key to print

  Scenario: A key the narrator gives stops working once the player opens it
    Given I gave "Ana" a new key and the player opened it on their phone
    When someone scans the QR code I was shown
    Then they see "This key is no longer valid."
    And the player's phone stays in the room as "Ana"

  Scenario: Only the narrator who gives a key sees it
    Given narrator "Bia" is also in room "ABCD2345"
    When I give "Ana" a new key
    Then "Bia" does not see the new QR code or link
    And "Bia" sees that the key of "Ana" was created just now

  Scenario: Giving a new key after revoking access
    Given I revoked the access of "Ana"
    When I choose "New key" for "Ana"
    And I confirm
    Then I see a QR code for "Ana"
    And "Ana" is no longer marked "no access"
    And the player can get "Ana" back with it

  Scenario: A key the narrator gives is shown only once
    Given I gave "Ana" a new key and closed it
    Then I cannot show that key again
    When I give "Ana" another new key
    Then the key I closed stops working

  Scenario: When two narrators give a new key, the last one counts
    Given narrator "Bia" is also in room "ABCD2345"
    When I give "Ana" a new key
    And "Bia" then gives "Ana" a new key
    Then scanning the QR code I was shown says "This key is no longer valid."
    And scanning the QR code "Bia" was shown opens the room as "Ana"

  Scenario: Deleting a character
    When I choose "Delete character" for "Ana"
    And I confirm
    Then "Ana" and her sheet are removed from the room
    And every device playing "Ana" leaves the room with "The narrator removed you from the room."
    And scanning her key afterwards shows "This key is no longer valid."

  Scenario: Rolls of a deleted character stay in the room history
    Given "Ana" rolled earlier in the session
    When I delete character "Ana"
    Then her earlier rolls still show in "Room rolls" with the name "Ana"

  Scenario Outline: Actions ask first
    Given narrator "Bia" is also in room "ABCD2345"
    When I choose "<action>" for "<member>"
    And I cancel
    Then nothing changes for "<member>"
    And every device of "<member>" stays in the room

    Examples:
      | action           | member |
      | Revoke access    | Ana    |
      | New key          | Ana    |
      | Delete character | Ana    |
      | Remove narrator  | Bia    |

  Scenario Outline: Other narrators see access changes live
    Given narrator "Bia" is also in room "ABCD2345"
    When I <action> "Ana" and confirm
    Then "Bia" sees <result> without reloading

    Examples:
      | action                  | result                              |
      | revoke the access of    | that "Ana" is marked "no access"    |
      | give a new key to       | that the key of "Ana" is new        |
      | delete character        | that "Ana" is gone                  |

  Scenario: Removing another narrator
    Given narrator "Bia" is also in room "ABCD2345"
    When I choose "Remove narrator" for "Bia"
    And I confirm
    Then "Bia" is removed from the room
    And every device of "Bia" leaves the room with "The narrator removed you from the room."
    And scanning her key afterwards shows "This key is no longer valid."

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
    And I recovered "Rui" on a new phone with my printed key
    Then "Bia" still has no "Remove narrator" for "Rui"

  Scenario: The creator's printed key is not used up by a recovery
    Given "Rui" is open on my phone
    When I scan my printed key of "Rui" on a new phone
    Then I am in room "ABCD2345" as "Rui" on the new phone
    And my phone stays in the room
    And my printout still works
    And I do not see a new key

  Scenario: The creator cuts off a copied key
    Given someone opened a copy of my printed key as "Rui"
    When I choose "New key" in the menu and confirm
    Then the other device leaves the room with "This key is no longer valid."
    And I stay in the room with the new key

  Scenario: A creator who comes back through a narrator link is not protected
    Given narrator "Bia" is also in room "ABCD2345"
    And I lost my phone and my printout
    When I join room "ABCD2345" through a narrator link made by "Bia" as "Rui"
    Then I am a new narrator "Rui" in the room
    And "Bia" has "Remove narrator" for the new "Rui"
    And the old entry of "Rui" is still listed and nobody can remove it

  Scenario: Removing an abandoned narrator frees a narrator place
    Given room "ABCD2345" has as many narrators as it allows, including "Bia" who lost her key
    When I remove narrator "Bia"
    Then a new narrator can join room "ABCD2345" through a narrator link

  Scenario: A narrator cannot remove themselves or manage other narrators' keys
    Given narrator "Bia" is also in room "ABCD2345"
    Then I have no "Remove narrator" for myself
    And I have no "Revoke access" or "New key" for "Bia"
    And I see no key date, last online or connection count for "Bia"
