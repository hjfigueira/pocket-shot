Feature: Recovery key
  As anyone in a room, player or narrator
  I want to see, print and replace the key of my character
  So that I can get back into the room as myself if I lose this device or clear its data

  Every member of a room (player character or narrator) has exactly one key at a time.
  The key this device keeps to come back to the room and the printed key are the same key:
  the printout only adds a link that jumps straight into the room.
  Creating a new key makes the previous one stop working everywhere: printouts, other devices, shared links.
  A printed key works once: opening it gives the new device a new key, and the printout and every other
  device of that character stop working. After that the character is on one device only.
  The key screen opens by itself after a member's first join on a device, and after coming back with a
  printed key, so the new key can be printed. Otherwise it opens only from the menu.
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"

  Scenario: A new player is shown their recovery key
    When I join room "ABCD2345" as a new player named "Ana" on 19 December 2026
    Then I see the "Your recovery key" screen
    And it shows a QR code, the room code "ABCD2345", the name "Ana" and the date 19 December 2026
    And it warns "Don't share this QR code. This is your recovery key: print it and keep it safe."
    And below it, in smaller text, it says "Anyone holding this key can enter the room as Ana."

  Scenario: The room creator is shown their recovery key
    When I create room "WXYZ6789" as narrator "Bia"
    Then I see the "Your recovery key" screen
    And it shows a QR code, the room code "WXYZ6789" and the name "Bia"

  Scenario: A narrator joining through a narrator link is shown their recovery key
    When I join room "ABCD2345" through a narrator link as "Caio"
    Then I see the "Your recovery key" screen
    And it shows the name "Caio"

  Scenario: The recovery key screen in Portuguese
    Given the app language is Portuguese
    When I join room "ABCD2345" as a new player named "Ana"
    Then the recovery key screen warns "Não compartilhe este QR code. Esta é sua chave de recuperação: imprima e guarde em um lugar seguro."

  Scenario: The recovery key screen fits a small phone
    Given I use a phone 360 pixels wide
    When I see the "Your recovery key" screen
    Then the QR code, the warning, "Print" and "Close" are all reachable without scrolling sideways

  Scenario: Printing the recovery key
    Given I see the "Your recovery key" screen as "Ana"
    When I choose "Print"
    Then the printed page shows only the QR code, the room code "ABCD2345", the name "Ana", the date and the warning
    And it says to scan it with the phone's camera
    And no buttons or menus of the app are printed

  Scenario: The key is never part of the address sent to the server
    Given I see the "Your recovery key" screen
    Then the QR code opens room "ABCD2345" with the key after the "#" of the address

  Scenario: Closing the key screen enters the room
    Given I see the "Your recovery key" screen as "Ana"
    When I close it without printing
    Then I am in room "ABCD2345" as "Ana"

  Scenario: A returning member is not shown the key again by itself
    Given I am "Ana" in room "ABCD2345" on this device and closed the key screen before
    When I open room "ABCD2345" again
    Then I do not see the "Your recovery key" screen

  Scenario: Members from before recovery keys keep their character and find the key in the menu
    Given I joined room "ABCD2345" as "Ana" before recovery keys existed
    When I open room "ABCD2345" again on the same device
    Then I am "Ana" with my sheet
    And I do not see the "Your recovery key" screen
    When I choose "Recovery key" in the menu
    Then I see the "Your recovery key" screen
    And scanning its QR code on another device opens room "ABCD2345" as "Ana"
    And this device then leaves the room and shows "This key is no longer valid."

  Scenario Outline: Every member can see and replace their own key from the menu
    Given I am in room "ABCD2345" as <role> "<name>"
    When I open the menu
    Then I see "Recovery key" and "New key"

    Examples:
      | role     | name |
      | player   | Ana  |
      | narrator | Rui  |

  Scenario: Seeing my key again from the menu
    Given I am in room "ABCD2345" as "Ana"
    And I printed my recovery key last week
    When I choose "Recovery key" in the menu
    Then I see the "Your recovery key" screen with the same QR code as my printout
    And my printout still works

  Scenario: Creating a new key
    Given I am in room "ABCD2345" as "Ana" on my phone
    And I printed my recovery key
    When I choose "New key" in the menu
    Then I am warned that the old key will stop working everywhere
    And I am asked to confirm
    When I confirm
    Then I see the "Your recovery key" screen with a new QR code
    And my phone stays in the room as "Ana"
    And scanning the key I printed earlier shows "This key is no longer valid."

  Scenario: A narrator creates a new key for themselves
    Given I am narrator "Rui" in room "ABCD2345"
    When I choose "New key" in the menu
    And I confirm
    Then I see the "Your recovery key" screen with a new QR code
    And I stay in the room as narrator "Rui"
    And my old key no longer works

  Scenario: Cancelling a new key changes nothing
    Given I am in room "ABCD2345" as "Ana"
    When I choose "New key" in the menu
    And I cancel
    Then my key is the same as before
    And my printout still works

  Scenario: Tabs of the same device share one key
    Given "Ana" is open in one tab on my phone
    When I open room "ABCD2345" in a second tab on the same phone
    Then both tabs are in the room as "Ana"
    And neither tab is told that the key is no longer valid

  Scenario: A new key made in one tab is kept when another tab of the same device is closed
    Given "Ana" is open in two tabs of the same browser on my phone
    When I choose "New key" in the first tab and confirm
    Then the second tab shows "This key is no longer valid."
    And the first tab stays in the room as "Ana"
    When I later open room "ABCD2345" again on this phone
    Then I am in the room as "Ana" with the new key
