Feature: Narrator manages access to characters
  As a narrator
  I want to revoke a character's key, give it a new one, or delete the character
  So that a leaked or lost key can be replaced and the right person keeps their character

  Each character has exactly one key. Revoking access locks everyone out of the character
  but keeps the character and its sheet; deleting the character removes it and its sheet.
  There is no room lock: anyone with the room code can still join as a new character.

  Background:
    Given I am narrator of room "ABCD2345"
    And player character "Ana" is open on two devices

  Scenario: Seeing a character's access
    When I open "Ana"
    Then I see when her key was created, when it was last used and on how many devices she is online

  Scenario: Players cannot manage access
    Given I am a player in room "ABCD2345"
    Then I have no way to revoke, renew or delete other characters

  Scenario: Revoking access
    When I choose "Revoke access" for "Ana"
    And I confirm
    Then both devices playing "Ana" leave the room
    And they show "This key is no longer valid; ask your narrator for a new one"
    And her printed key stops working
    And "Ana" and her sheet stay in the room
    And I still see "Ana" among the characters as having no access

  Scenario: Giving a character a new key
    When I choose "New key" for "Ana"
    And I confirm
    Then her old key stops working everywhere
    And both devices playing "Ana" leave the room
    And I see a QR code and a link that open the room as "Ana"
    And I can show, share or print it
    When the player scans the new QR code
    Then they are in the room as "Ana" with her sheet

  Scenario: Giving a new key after revoking access
    Given I revoked the access of "Ana"
    When I choose "New key" for "Ana"
    And I confirm
    Then I see a QR code for "Ana"
    And the player can get "Ana" back with it

  Scenario: A key the narrator gives is shown only once
    Given I gave "Ana" a new key and closed it
    Then I cannot show that key again
    And I can give her another new key, which replaces it

  Scenario: Deleting a character
    When I choose "Delete character" for "Ana"
    And I confirm
    Then "Ana" and her sheet are removed from the room
    And every device playing "Ana" leaves the room
    And her key stops working

  Scenario: Actions ask first
    When I choose "Revoke access", "New key" or "Delete character"
    Then nothing changes until I confirm

  Scenario: Another narrator sees the changes
    Given another narrator is in the room
    When I revoke the access of "Ana"
    Then the other narrator sees that "Ana" has no access
