Feature: My User ID: see it, copy it, change it
  As anyone in a room, player or narrator
  I want to see, copy and change my User ID
  So that I can get back into all my rooms from another device, and cut off a copy of my ID

  Each device holds one User ID, the same in every room and in both roles. It opens every room
  where it has a character. Only its owner can change it; narrators never see, make or replace anyone's ID.
  A User ID is secret even though it is called "ID": it is never shown as a QR code, printed, shared or put in an address.
  New User IDs look like "3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47".
  The "Your User ID" screen ("Seu ID do usuário") is a popup: over the room from the menu, where a tap outside closes
  it; over an empty page on the way into a room, where only its button or Escape does. It shows the ID as text with the line
  "This ID opens all your rooms. Don't share it. Write it down to use on another device."
  ("Este ID abre todas as suas salas. Não compartilhe. Anote para usar em outro aparelho.")
  It shows no room code, character name or date. Its only buttons are "Copy" and "Close".
  It opens by itself only after the device made its User ID on its very first join, after "Change my User ID",
  and once after this device's rooms move to one User ID (see "One User ID in every room").
  Otherwise it opens from the menu item "My User ID" ("Meu ID do usuário").
  In the menu, "My User ID", "Change my User ID" and, for players, "Leave and delete my sheet" are together under the
  label "My account" ("Minha conta"); "Leave room" is a button at the top of the room. Without any of these items the label is hidden.
  "Change my User ID" ("Trocar meu ID do usuário") makes a new ID for all my rooms at once; the old one stops
  working in every room, on other devices and wherever it is written down.
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"

  Scenario: A device's very first join shows its new User ID
    Given a phone that has never opened the app
    When I join room "ABCD2345" as a new player named "Ana"
    Then I see the "Your User ID" screen
    And it shows my User ID as text
    And it says "This ID opens all your rooms. Don't share it. Write it down to use on another device."
    And it shows no room code, no character name, no date and no QR code

  Scenario: The key screen offers only Copy and a way on
    Given I see the "Your User ID" screen
    Then I see the buttons "Copy" and "Go to the room", or "Close" when I opened it from the menu
    And I see no "Print" or "Share" button

  Scenario: Copying the User ID
    Given I see the "Your User ID" screen
    When I press "Copy"
    Then the clipboard holds only my User ID, without any text around it
    And I briefly see "ID copied"

  Scenario: New User IDs share one readable form
    Given a phone that has never opened the app
    When I join room "ABCD2345" as a new player named "Ana"
    Then my User ID is 36 characters long: digits and the letters a to f in five groups joined by hyphens
    And it has no capital letters

  Scenario: Creating a room on a new device shows its new User ID
    Given a phone that has never opened the app
    When I create room "WXYZ6789" as narrator "Bia"
    Then I see the "Your User ID" screen with my User ID

  Scenario: Joining another room does not show the key screen again
    Given this device joined room "ABCD2345" as "Ana" and closed the "Your User ID" screen
    When I join room "WXYZ6789" for the first time as "Ana"
    Then I do not see the "Your User ID" screen

  Scenario: A narrator joining through a narrator link on a new device is shown their User ID
    Given a phone that has never opened the app
    When I join room "ABCD2345" through a narrator link as "Caio"
    Then I see the "Your User ID" screen with my User ID

  Scenario: The key screen in Portuguese
    Given the app language is Portuguese
    And a phone that has never opened the app
    When I join room "ABCD2345" as a new player named "Ana"
    Then I see the "Seu ID do usuário" screen
    And it says "Este ID abre todas as suas salas. Não compartilhe. Anote para usar em outro aparelho."
    And its buttons are "Copiar" and "Fechar"

  Scenario: The key screen fits a small phone
    Given I use a phone 360 pixels wide
    When I see the "Your User ID" screen
    Then the whole User ID can be read without scrolling sideways
    And the text, "Copy" and "Close" are all reachable without scrolling sideways

  Scenario: The User ID never appears in an address
    Given I joined room "ABCD2345" as "Ana" and see the "Your User ID" screen
    Then the address bar does not contain my User ID
    And the room QR code and the room link I can share do not contain my User ID

  Scenario: Closing the key screen enters the room
    Given I joined room "ABCD2345" as "Ana" and see the "Your User ID" screen
    When I press "Close" without copying
    Then I am in room "ABCD2345" as "Ana"

  Scenario: A returning member is not shown the key again by itself
    Given I am "Ana" in room "ABCD2345" on this device and closed the key screen before
    When I open room "ABCD2345" again
    Then I do not see the "Your User ID" screen

  Scenario Outline: Every member sees "My User ID" and "Change my User ID" in the menu
    Given I am in room "ABCD2345" as <role> "<name>"
    When I open the menu
    Then I see "My User ID" and "Change my User ID" under "My account"
    And I see no "Recovery key" or "New key"

    Examples:
      | role     | name |
      | player   | Ana  |
      | narrator | Rui  |

  Scenario: A room still on its old key hides the User ID items until it moves
    Given this device plays "Ana" in room "ABCD2345" with that room's old key
    And the room could not move to this device's User ID yet
    When I open the menu
    Then I do not see "My User ID" or "Change my User ID"
    And "My account" holds only "Leave and delete my sheet"

  Scenario: The menu in Portuguese
    Given the app language is Portuguese
    And I am in room "ABCD2345" as "Ana"
    When I open the menu
    Then I see "Meu ID do usuário", "Trocar meu ID do usuário" and "Sair e apagar minha ficha" under "Minha conta"

  Scenario: Seeing my User ID again from the menu
    Given I am in room "ABCD2345" as "Ana"
    And I wrote down my User ID last week
    When I choose "My User ID" in the menu
    Then I see the "Your User ID" screen with the same User ID I wrote down
    And the User ID I wrote down still works

  Scenario: My User ID is the same in every room and role
    Given this device plays "Ana" in room "ABCD2345" and is narrator "Ana" in room "WXYZ6789"
    When I choose "My User ID" in the menu of each room
    Then both screens show the same User ID

  Scenario: Changing my User ID asks first
    Given I am in room "ABCD2345" as "Ana"
    When I choose "Change my User ID" in the menu
    Then I am warned "Your current User ID will stop working in all your rooms, on other devices and wherever it is written down. Create a new one?"
    And I am asked to confirm

  Scenario: The change warning in Portuguese
    Given the app language is Portuguese
    And I am in room "ABCD2345" as "Ana"
    When I choose "Trocar meu ID do usuário" in the menu
    Then I am warned "Seu ID atual deixa de funcionar em todas as suas salas, em outros aparelhos e onde estiver anotado. Criar um novo?"

  Scenario: Changing my User ID changes it in every room at once
    Given this device plays "Ana" in room "ABCD2345" and in room "WXYZ6789"
    And I wrote down my User ID
    When I choose "Change my User ID" in the menu of room "ABCD2345" and confirm
    Then I see the "Your User ID" screen with a User ID different from the one I wrote down
    And I stay in room "ABCD2345" as "Ana"
    And opening room "WXYZ6789" on this device later enters as "Ana" with the new User ID
    And entering the User ID I wrote down on another device no longer opens either room as "Ana"

  Scenario: A narrator changes their own User ID
    Given I am narrator "Rui" in room "ABCD2345"
    When I choose "Change my User ID" in the menu
    And I confirm
    Then I see the "Your User ID" screen with a new User ID
    And I stay in the room as narrator "Rui"
    And my old User ID no longer works

  Scenario: Cancelling a change changes nothing
    Given I am in room "ABCD2345" as "Ana"
    When I choose "Change my User ID" in the menu
    And I cancel
    Then my User ID is the same as before
    And the User ID I wrote down still works

  Scenario: Tabs of the same device share one User ID
    Given "Ana" is open in one tab on my phone
    When I open room "ABCD2345" in a second tab on the same phone
    Then both tabs are in the room as "Ana"
    And neither tab shows an error

  Scenario: Other tabs of the same device follow a change by themselves
    Given "Ana" is open in two tabs of the same browser on my phone
    And this phone also has room "WXYZ6789" open in a third tab
    When I choose "Change my User ID" in the first tab and confirm
    Then the second and third tabs reconnect by themselves with the new User ID
    And they do not show "Your User ID was changed on another device. Type the new one to continue."

  Scenario: Other devices connected with the old User ID are sent to the home screen
    Given "Ana" is open on my phone and on my tablet
    When I choose "Change my User ID" on my phone and confirm
    Then my tablet leaves the room
    And it shows the home screen with "Your User ID was changed on another device. Type the new one to continue."
    And its "User ID" field does not show the old User ID

  Scenario: The other-device message in Portuguese
    Given the app language is Portuguese
    And "Ana" is open on my tablet
    When I change my User ID on my phone
    Then my tablet shows "Seu ID do usuário foi trocado em outro aparelho. Digite o novo para continuar."

  Scenario: Typing the new User ID on the other device gets every room back
    Given my tablet shows "Your User ID was changed on another device. Type the new one to continue."
    When I type room code "ABCD2345" and my new User ID and press "Join"
    Then my tablet is in room "ABCD2345" as "Ana"
    And opening any other room in its Recent rooms later enters with the new User ID

  Scenario: A room where my access was removed stays removed after a change
    Given this device plays "Ana" in room "ABCD2345" and "Ana" in room "WXYZ6789"
    And the narrator of room "WXYZ6789" removed the access of "Ana"
    When I change my User ID in room "ABCD2345"
    And I open room "WXYZ6789"
    Then I see "The narrator removed your access to this room."
    And no new character is created in room "WXYZ6789"

  Scenario: Changing my User ID over and over is slowed down
    Given I am in room "ABCD2345" as player "Ana"
    And I changed my User ID 10 times in the last minute
    When I change my User ID again
    Then I see "Too many actions. Wait a moment." ("Muitas ações seguidas. Espere um pouco.")
    And my last User ID still works

  Scenario: Changes of User ID from one network are limited too
    Given 10 changes of User ID came from my network in the last minute, whoever made them
    When I change my User ID from that network
    Then I see "Too many actions. Wait a moment." ("Muitas ações seguidas. Espere um pouco.")
    And my User ID still works

  Scenario: Changing my User ID needs a connection
    Given I am in room "ABCD2345" as "Ana" and the connection is lost
    When I choose "Change my User ID" and confirm
    Then I see "No connection. Try again when you are online."
    And my User ID is the same as before
