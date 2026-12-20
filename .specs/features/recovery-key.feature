Feature: Recovery key (User ID)
  As anyone in a room, player or narrator
  I want to see, copy and replace the User ID of my character
  So that I can get back into the room as myself if I lose this device or clear its data

  Every member of a room (player character or narrator) has exactly one User ID at a time.
  The User ID is the member's recovery key for that room: the ID this device keeps to come back
  and the ID the user writes down are the same.
  A User ID is secret even though it is called "ID": it is never shown as a QR code, printed, shared or put in an address.
  New User IDs look like "3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47"; IDs made before this change keep their old form.
  Creating a new User ID makes the previous one stop working everywhere: other devices and anything written down.
  The key screen opens by itself after a member's first join on a device, and after recovering with a typed
  User ID, so the new ID can be written down. Otherwise it opens only from the menu.
  The key screen's only buttons are "Copy" and "Close".
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"

  Scenario: A new player is shown their User ID
    When I join room "ABCD2345" as a new player named "Ana" on 19 December 2026
    Then I see the "Your recovery key" screen
    And it shows, in this order, the room code "ABCD2345", the name "Ana", my User ID as text and the date 19 December 2026
    And it warns "Don't share your User ID. It is your recovery key for this room: write it down and keep it safe."
    And below it, in smaller text, it says "Anyone holding this ID can enter the room as Ana."
    And it shows no QR code

  Scenario: The key screen offers only Copy and Close
    Given I see the "Your recovery key" screen as "Ana"
    Then I see the buttons "Copy" and "Close"
    And I see no "Print" or "Share" button

  Scenario: Copying the User ID
    Given I see the "Your recovery key" screen as "Ana"
    When I press "Copy"
    Then the clipboard holds only my User ID, without the room code, the name or any text around it
    And I briefly see "ID copied"

  Scenario: New User IDs share one readable form
    When I join room "ABCD2345" as a new player named "Ana"
    Then my User ID is 36 characters long: digits and the letters a to f in five groups joined by hyphens
    And it has no capital letters

  Scenario: The room creator is shown their User ID
    When I create room "WXYZ6789" as narrator "Bia"
    Then I see the "Your recovery key" screen
    And it shows the room code "WXYZ6789", the name "Bia" and my User ID

  Scenario: A narrator joining through a narrator link is shown their User ID
    When I join room "ABCD2345" through a narrator link as "Caio"
    Then I see the "Your recovery key" screen
    And it shows the name "Caio" and my User ID

  Scenario: The key screen in Portuguese
    Given the app language is Portuguese
    When I join room "ABCD2345" as a new player named "Ana"
    Then the recovery key screen warns "Não compartilhe seu ID do usuário. Ele é sua chave de recuperação desta mesa: anote e guarde em um lugar seguro."
    And its buttons are "Copiar" and "Fechar"

  Scenario: The key screen fits a small phone
    Given I use a phone 360 pixels wide
    When I see the "Your recovery key" screen
    Then the whole User ID can be read without scrolling sideways
    And the warning, "Copy" and "Close" are all reachable without scrolling sideways

  Scenario: The User ID never appears in an address
    Given I joined room "ABCD2345" as "Ana" and see the "Your recovery key" screen
    Then the address bar does not contain my User ID
    And the room QR code and the room link I can share do not contain my User ID

  Scenario: Closing the key screen enters the room
    Given I see the "Your recovery key" screen as "Ana"
    When I press "Close" without copying
    Then I am in room "ABCD2345" as "Ana"

  Scenario: A returning member is not shown the key again by itself
    Given I am "Ana" in room "ABCD2345" on this device and closed the key screen before
    When I open room "ABCD2345" again
    Then I do not see the "Your recovery key" screen

  Scenario: Members with an older key keep it and see it as it is
    Given I joined room "ABCD2345" as "Ana" before User IDs looked like "3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47"
    When I open room "ABCD2345" again on the same device
    Then I am "Ana" with my sheet
    And I do not see the "Your recovery key" screen
    When I choose "Recovery key" in the menu
    Then I see my User ID in its older form, as it is
    And entering that User ID for room "ABCD2345" on another device opens the room as "Ana"
    And this device then leaves the room and shows "This key is no longer valid."

  Scenario Outline: Every member can see and replace their own User ID from the menu
    Given I am in room "ABCD2345" as <role> "<name>"
    When I open the menu
    Then I see "Recovery key" and "New key"

    Examples:
      | role     | name |
      | player   | Ana  |
      | narrator | Rui  |

  Scenario: Seeing my User ID again from the menu
    Given I am in room "ABCD2345" as "Ana"
    And I wrote down my User ID last week
    When I choose "Recovery key" in the menu
    Then I see the "Your recovery key" screen with the same User ID I wrote down
    And the User ID I wrote down still works

  Scenario: Creating a new User ID
    Given I am in room "ABCD2345" as "Ana" on my phone
    And I wrote down my User ID
    When I choose "New key" in the menu
    Then I am warned "Your current User ID will stop working everywhere: other devices and anywhere it is written down. Create a new one?"
    And I am asked to confirm
    When I confirm
    Then I see the "Your recovery key" screen with a User ID different from the one I wrote down
    And my phone stays in the room as "Ana"
    And entering the User ID I wrote down for room "ABCD2345" on another device shows "This key is no longer valid."

  Scenario: A narrator creates a new User ID for themselves
    Given I am narrator "Rui" in room "ABCD2345"
    When I choose "New key" in the menu
    And I confirm
    Then I see the "Your recovery key" screen with a new User ID
    And I stay in the room as narrator "Rui"
    And my old User ID no longer works

  Scenario: Cancelling a new User ID changes nothing
    Given I am in room "ABCD2345" as "Ana"
    When I choose "New key" in the menu
    And I cancel
    Then my User ID is the same as before
    And the User ID I wrote down still works

  Scenario: Tabs of the same device share one User ID
    Given "Ana" is open in one tab on my phone
    When I open room "ABCD2345" in a second tab on the same phone
    Then both tabs are in the room as "Ana"
    And neither tab is told that the key is no longer valid

  Scenario: A new User ID made in one tab is kept when another tab of the same device is closed
    Given "Ana" is open in two tabs of the same browser on my phone
    When I choose "New key" in the first tab and confirm
    Then the second tab shows "This key is no longer valid."
    And the first tab stays in the room as "Ana"
    When I later open room "ABCD2345" again on this phone
    Then I am in the room as "Ana" with the new User ID

  Scenario: Creating new User IDs over and over is slowed down
    Given I am in room "ABCD2345" as player "Ana"
    And I created a new User ID 10 times in the last minute
    When I create a new User ID again
    Then I see "Too many actions. Wait a moment." ("Muitas ações seguidas. Espere um pouco.")
    And my last User ID still works
