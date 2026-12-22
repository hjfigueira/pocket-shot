Feature: User ID on the home screen
  As a player or narrator
  I want the home screen to hold my User ID
  So that coming back needs no typing and a new device needs only my ID once and the room codes

  A closed line under the name shows the start of the User ID ("ID do usuário"). Pressing it opens the "User ID" field
  with the whole ID, "Copy" and "Forget this User ID" (see "Home screen").
  This device holds one User ID, the same for every room and both roles. The device makes it when the app first opens.
  An emptied field stands for this device's User ID.
  Typing another User ID and joining a room enters as the person that ID belongs to (see "Recover a character
  with a User ID"). Nobody is asked anything extra.
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"
    And a player character "Ana" in that room

  Scenario: The User ID in Portuguese
    Given the app language is Portuguese
    When I open the User ID line
    Then the field is labelled "ID do usuário"
    And I see "Copiar" and "Esquecer este ID"

  Scenario: The field shows this device's User ID whatever the room code
    Given this device plays "Ana" in room "ABCD2345"
    When I open the User ID line
    Then the "User ID" field shows the User ID of this device
    When I type the room code "WXYZ6789", a room this device has never joined
    Then the "User ID" field still shows the User ID of this device

  Scenario: Copying the User ID
    When I open the User ID line and press "Copy"
    Then I see "ID copied" and my whole User ID is on the clipboard

  Scenario: A typed User ID is not overwritten
    When I type a User ID in the "User ID" field
    And I type another room code
    Then the "User ID" field still shows what I typed

  Scenario: The browser does not suggest or correct the User ID
    When I type in the "User ID" field
    Then the browser does not offer earlier entries
    And it does not mark the ID as misspelled or capitalise it

  Scenario: Joining with this device's User ID returns as that character
    Given this device plays "Ana" in room "ABCD2345"
    When I type the room code "ABCD2345" and press "Join"
    Then I am in room "ABCD2345" as "Ana" with her sheet
    And I do not see the "Your User ID" screen
    And this device's User ID has not changed
    And her other devices stay in the room

  Scenario: Joining a room for the first time with this device's User ID
    Given this device plays "Ana" in room "ABCD2345" and has never joined room "WXYZ6789"
    When I type the room code "WXYZ6789" and press "Join" as a player named "Ana"
    Then I am not asked anything
    And a new character "Ana" joins room "WXYZ6789"
    And I see her new sheet
    And I do not see "Your character in this room was not found."
    And I do not see the "Your User ID" screen

  Scenario: The first join on a new device shows its User ID
    Given a phone that has never opened the app
    When I type the room code "ABCD2345" and press "Join" with the name "Caio"
    Then a new character "Caio" with a new sheet joins room "ABCD2345"
    And I see the "Your User ID" screen with the User ID the home screen showed

  Scenario Outline: A malformed User ID is caught on the device
    Given I typed the room code "ABCD2345"
    When I type "<value>" in the "User ID" field and press "Join"
    Then I see "This is not a valid User ID."
    And I stay on the home screen
    And the attempt does not count as a wrong User ID for my network
    And this device's User ID has not changed

    Examples:
      | value                      |
      | ana                        |
      | 3f2a9c1e-7b4d              |
      | 3f2a9c1e-7b4d-4e8a-9f0c-zz |

  Scenario Outline: The User ID is accepted however it is typed
    Given the User ID of "Ana" is "3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47"
    And a phone that has never opened the app
    When I type the room code "ABCD2345" and her User ID <how> in the "User ID" field and press "Join"
    Then I am in room "ABCD2345" as "Ana"

    Examples:
      | how                                                        |
      | in capital letters: "3F2A9C1E-7B4D-4E8A-9F0C-2D6B1A5E8C47" |
      | with spaces before and after it                            |
      | without hyphens: "3f2a9c1e7b4d4e8a9f0c2d6b1a5e8c47"        |

  Scenario: The device keeps the User ID in its standard form
    Given I am "Rui", the creator of room "ABCD2345", and my User ID is "3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47"
    And a phone that has never opened the app
    When I type the room code "ABCD2345" and "3F2A9C1E-7B4D-4E8A-9F0C-2D6B1A5E8C47" and press "Join"
    Then I am in room "ABCD2345" as narrator "Rui"
    And the "User ID" field later shows "3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47"
    And pressing "Join" for room "ABCD2345" later is an ordinary return, without the "Your User ID" screen

  Scenario: Create room does not disturb my other devices
    Given "Ana" is open on my tablet
    And my phone holds the same User ID
    When I press "Create room" on my phone as "Bia"
    Then a new room is created with "Bia" as its creator
    And my tablet stays in room "ABCD2345" as "Ana"

  Scenario: A home screen left open while another tab changed the User ID
    Given the home screen is open in two tabs of the same browser
    And in the first tab I entered room "ABCD2345" as "Ana" and changed my User ID
    When I join room "ABCD2345" in the second tab without touching the "User ID" field
    Then the second tab enters room "ABCD2345" as "Ana" with the new User ID
    And no new character is created

  Scenario: The field fits a small phone
    Given I use a phone 360 pixels wide
    When I open the User ID line
    Then the whole User ID can be read without scrolling sideways

  Scenario: A device can forget its User ID
    Given this device has a User ID and Recent rooms
    When I press "Forget this User ID" ("Esquecer este ID")
    Then I am asked "This device forgets your User ID and its Recent rooms. Without the ID written down you cannot
      get back in. Forget it?" ("Este aparelho esquece seu ID do usuário e as salas recentes. Sem o ID anotado você
      não consegue voltar. Esquecer?")
    When I confirm
    Then this device has a new User ID and no Recent rooms
    And my name and language stay
    And typing the ID I wrote down with a room code gets my character back

  Scenario: Cancelling keeps the User ID on the device
    When I press "Forget this User ID" and cancel
    Then the "User ID" field still shows my User ID and Recent rooms are still listed

  Scenario: A room open in another tab does not bring the forgotten User ID back
    Given "Ana" is open in another tab of this browser
    When I press "Forget this User ID" and confirm
    Then the other tab keeps playing as "Ana", also after its connection drops and comes back
    And this device keeps its new User ID and has no Recent rooms
