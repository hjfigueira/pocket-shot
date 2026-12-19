Feature: Recovery key
  As anyone in a room, player or narrator
  I want to see and print the key of my character
  So that I can get back into the room as myself if I lose this device or clear its data

  Every member of a room (player character or narrator) has exactly one key.
  The key this device keeps to come back to the room and the printed key are the same key:
  the printout only adds a link that jumps straight into the room.
  Creating a new key revokes the previous one everywhere: printouts, other devices, shared links.

  Background:
    Given a room "ABCD2345" with a narrator

  Scenario: A new player is shown their recovery key
    When I join room "ABCD2345" as a new player named "Ana"
    Then I see the "Your recovery key" screen
    And it shows a QR code, the room code "ABCD2345" and the name "Ana"
    And it warns that anyone holding this key can enter the room as "Ana"

  Scenario: A new narrator is shown their recovery key
    When I create room "WXYZ6789" as narrator "Rui"
    Then I see the "Your recovery key" screen
    And it shows a QR code, the room code "WXYZ6789" and the name "Rui"

  Scenario: A narrator joining through a narrator link is shown their recovery key
    When I join room "ABCD2345" through a narrator link as "Bia"
    Then I see the "Your recovery key" screen

  Scenario: Printing the recovery key
    Given I see the "Your recovery key" screen
    When I choose "Print"
    Then the printed page shows only the QR code, the room code, the name, the date and the warning
    And no app controls are printed

  Scenario: The key never reaches the server in the address
    Given I see the "Your recovery key" screen
    Then the QR code links to the room with the key after the "#" of the address

  Scenario: Skipping the key for now
    Given I see the "Your recovery key" screen
    When I close it without printing
    Then I am in the room
    And the screen does not open again by itself

  Scenario: A returning member is not shown the key again by itself
    Given I already am "Ana" in room "ABCD2345" on this device
    When I join room "ABCD2345" again
    Then I do not see the "Your recovery key" screen

  Scenario: Seeing my key again from the menu
    Given I am in room "ABCD2345" as "Ana"
    When I choose "Recovery key" in the menu
    Then I see the "Your recovery key" screen with the same key as before
    And a key I printed earlier still works

  Scenario: Creating a new key
    Given I am in room "ABCD2345" as "Ana" on my phone
    And "Ana" is also open on my tablet
    And I printed my recovery key
    When I choose "New key" in the menu
    Then I am warned that the old key will stop working everywhere
    When I confirm
    Then I see the "Your recovery key" screen with a new QR code
    And my phone stays in the room with the new key
    And my tablet leaves the room and shows "This key is no longer valid; ask your narrator for a new one"
    And the key I printed earlier no longer works
