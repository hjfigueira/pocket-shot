Feature: Narrator manages access to characters
  As a narrator
  I want to revoke a character's User ID, give it a new one, or delete the character
  So that a leaked or lost User ID can be replaced and the right person keeps their character

  Each character has exactly one User ID, its recovery key for the room. Revoking access locks everyone out of the character
  but keeps the character and its sheet; deleting the character removes it and its sheet.
  "Delete character" replaces the old "Remove from room".
  Nothing changes until the narrator confirms, and every narrator in the room sees changes live.
  Access details and actions are for narrators only. A narrator manages player characters' keys,
  never other narrators' keys; the only action on another narrator is "Remove narrator".
  The narrator who created the room can remove any other narrator, but no other narrator can remove them.
  Removing a narrator also makes every narrator link made before it stop working.
  A User ID the narrator gives works once: when the player enters it on the home screen, they get their own new ID.
  The narrator sees that User ID once, as text, and can only copy it or close it: no QR code, link, share or print.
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
    And the User ID she wrote down stops working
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
    Then her old User ID stops working everywhere
    And both tabs playing "Ana" leave the room with "This key is no longer valid."
    And I see the new User ID of "Ana" as text
    And the screen says "Give this ID only to the person who plays Ana. It is shown only now."
    And it says "It works once: when they enter it, they get their own ID."
    And its only buttons are "Copy" and "Close"
    And it shows no QR code, link, "Share" or "Print"
    When the player enters that User ID for room "ABCD2345" on the home screen
    Then they are in the room as "Ana" with her sheet
    And they see their own "Your recovery key" screen with a new User ID
    And it says "This is a new User ID. Your old one no longer works."

  Scenario: Copying a User ID I give
    Given I chose "New key" for "Ana", confirmed and see her new User ID
    When I press "Copy"
    Then the clipboard holds only that User ID, without any text around it
    And I briefly see "ID copied"

  Scenario: A User ID the narrator gives stops working once the player enters it
    Given I gave "Ana" a new User ID and the player entered it on their phone
    When someone enters the User ID I was shown for room "ABCD2345"
    Then they see "This key is no longer valid."
    And the player's phone stays in the room as "Ana"

  Scenario: Only the narrator who gives a User ID sees it
    Given narrator "Bia" is also in room "ABCD2345"
    When I give "Ana" a new User ID
    Then "Bia" does not see the new User ID
    And "Bia" sees that the key of "Ana" was created just now

  Scenario: Giving a new User ID after revoking access
    Given I revoked the access of "Ana"
    When I choose "New key" for "Ana"
    And I confirm
    Then I see a new User ID for "Ana"
    And "Ana" is no longer marked "no access"
    And the player can get "Ana" back with it

  Scenario: A User ID the narrator gives is shown only once
    Given I gave "Ana" a new User ID and closed it
    Then I cannot show that User ID again
    When I give "Ana" another new User ID
    Then the User ID I closed stops working

  Scenario: When two narrators give a new User ID, the last one counts
    Given narrator "Bia" is also in room "ABCD2345"
    When I give "Ana" a new User ID
    And "Bia" then gives "Ana" a new User ID
    Then entering the User ID I was shown for room "ABCD2345" says "This key is no longer valid."
    And entering the User ID "Bia" was shown opens the room as "Ana"

  Scenario: Deleting a character
    When I choose "Delete character" for "Ana"
    And I confirm
    Then "Ana" and her sheet are removed from the room
    And every device playing "Ana" leaves the room with "The narrator removed you from the room."
    And entering her User ID afterwards shows "This key is no longer valid."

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
      | give a new User ID to   | that the key of "Ana" is new        |
      | delete character        | that "Ana" is gone                  |

  Scenario: Removing another narrator
    Given narrator "Bia" is also in room "ABCD2345"
    When I choose "Remove narrator" for "Bia"
    And I confirm
    Then "Bia" is removed from the room
    And every device of "Bia" leaves the room with "The narrator removed you from the room."
    And entering her User ID afterwards shows "This key is no longer valid."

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

  Scenario: The creator's User ID is not used up by a recovery
    Given "Rui" is open on my phone
    When I enter my User ID of "Rui" for room "ABCD2345" on a new phone
    Then I am in room "ABCD2345" as "Rui" on the new phone
    And my phone stays in the room
    And the User ID I wrote down still works
    And I do not see a new User ID

  Scenario: The creator cuts off a copied User ID
    Given someone entered a copy of my User ID and is in the room as "Rui"
    When I choose "New key" in the menu and confirm
    Then the other device leaves the room with "This key is no longer valid."
    And I stay in the room with the new User ID

  Scenario: A creator who comes back through a narrator link is not protected
    Given narrator "Bia" is also in room "ABCD2345"
    And I lost my phone and the User ID I wrote down
    When I join room "ABCD2345" through a narrator link made by "Bia" as "Rui"
    Then I am a new narrator "Rui" in the room
    And "Bia" has "Remove narrator" for the new "Rui"
    And the old entry of "Rui" is still listed and nobody can remove it

  Scenario: Removing an abandoned narrator frees a narrator place
    Given room "ABCD2345" has as many narrators as it allows, including "Bia" who lost her User ID
    When I remove narrator "Bia"
    Then a new narrator can join room "ABCD2345" through a narrator link

  Scenario: A narrator cannot remove themselves or manage other narrators' keys
    Given narrator "Bia" is also in room "ABCD2345"
    Then I have no "Remove narrator" for myself
    And I have no "Revoke access" or "New key" for "Bia"
    And I see no key date, last online or connection count for "Bia"

  Scenario: Key changes by a narrator are slowed down, but only for that narrator
    Given I am narrator "Rui" in room "ABCD2345" with player "Ana"
    And I gave or revoked keys 10 times in the last minute
    When I give "Ana" a new key again
    Then I see "Too many actions. Wait a moment." ("Muitas ações seguidas. Espere um pouco.")
    And "Ana" can still create a new User ID for herself
