Feature: User ID field on the home screen
  As a player or narrator
  I want the home screen to hold my User ID for the room I type
  So that coming back needs no typing and recovering on a new device needs only the room code and my ID

  A "User ID" field ("ID do usuário" in Portuguese) sits directly below the room code field.
  Under it, a hint says "Your recovery key for this room. Don't share it."
  ("Sua chave de recuperação desta mesa. Não compartilhe.")
  For a valid room code it is filled with the User ID this device holds for that room and the chosen
  "I am" role, and left empty when the device holds none; with no valid room code it is empty.
  A value the user typed is kept while the room code and the role stay the same.
  On "Join": the prefilled ID unchanged returns as that character; an empty field joins as a new character;
  any other ID recovers the character it belongs to (see "Recover a character with a User ID").
  The User ID decides the role: an ID of the other role switches the "I am" choice.
  "Create room" ignores the field.
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"
    And a player character "Ana" in that room

  Scenario: The field sits below the room code
    When I open the home page
    Then I see a "User ID" field directly below the "Room code" field
    And the round buttons are under the "User ID" field

  Scenario: The field in Portuguese
    Given the app language is Portuguese
    When I open the home page
    Then the field below "Código da sala" is labelled "ID do usuário"

  Scenario: The field is empty without a valid room code
    Given this device plays "Ana" in room "ABCD2345"
    When I open the home page with an empty room code
    Then the "User ID" field is empty
    When I type the room code "ABCD"
    Then the "User ID" field is still empty

  Scenario: The field is filled for a room this device plays in
    Given this device plays "Ana" in room "ABCD2345"
    When I type the room code "ABCD2345" with "Player" chosen
    Then the "User ID" field shows the User ID of "Ana"

  Scenario: The field follows the chosen role
    Given this device plays "Ana" in room "ABCD2345" and is not a narrator there
    And the home page shows room code "ABCD2345" with the User ID of "Ana"
    When I choose "Narrator"
    Then the "User ID" field is empty
    When I choose "Player" again
    Then the "User ID" field shows the User ID of "Ana"

  Scenario: The field follows the room code
    Given this device plays "Ana" in room "ABCD2345" and nobody in room "WXYZ6789"
    And the home page shows room code "ABCD2345" with the User ID of "Ana"
    When I change the room code to "WXYZ6789"
    Then the "User ID" field is empty

  Scenario: A room link fills the field
    Given this device plays "Ana" in room "ABCD2345"
    When I open the room link of "ABCD2345" with "Player" chosen
    Then the home page shows room code "ABCD2345"
    And the "User ID" field shows the User ID of "Ana"

  Scenario: A typed User ID is not overwritten
    Given the home page shows room code "ABCD2345"
    When I type a User ID in the "User ID" field
    And I change my name
    Then the "User ID" field still shows what I typed

  Scenario: The browser does not suggest or correct the User ID
    When I type in the "User ID" field
    Then the browser does not offer earlier entries
    And it does not mark the ID as misspelled or capitalise it

  Scenario: Joining with the prefilled User ID returns as that character
    Given this device plays "Ana" in room "ABCD2345"
    And the home page shows room code "ABCD2345" with her User ID
    When I press "Join"
    Then I am in room "ABCD2345" as "Ana" with her sheet
    And I do not see the "Your recovery key" screen
    And her User ID has not changed
    And her other devices stay in the room

  Scenario: Joining with an empty field on a device without a character joins as new
    Given this device has no character in room "ABCD2345"
    When I type the room code "ABCD2345", leave the "User ID" field empty and press "Join" with the name "Caio"
    Then I am not asked anything
    And a new character "Caio" with an empty sheet joins room "ABCD2345"
    And I see the "Your recovery key" screen

  Scenario: Emptying the field when the device already plays someone asks first
    Given this device plays "Ana" in room "ABCD2345"
    And the home page shows room code "ABCD2345" with her User ID
    When I empty the "User ID" field and press "Join"
    Then I am asked "Join as a new character? Ana stays in the room, but this device forgets their User ID."

  Scenario: The question in Portuguese
    Given the app language is Portuguese
    And this device plays "Ana" in room "ABCD2345"
    When I empty the "ID do usuário" field and press "Entrar"
    Then I am asked "Entrar como novo personagem? Ana continua na sala, mas este aparelho esquece o ID dele."

  Scenario: Confirming joins as a new character
    Given I emptied the "User ID" field for room "ABCD2345" where this device plays "Ana" and pressed "Join"
    When I confirm with the name "Caio"
    Then a new character "Caio" with an empty sheet joins room "ABCD2345"
    And I see the "Your recovery key" screen with a new User ID
    And "Ana" and her sheet stay in the room
    And when I open the home page with room code "ABCD2345" later, the field shows the User ID of "Caio"

  Scenario: Cancelling keeps the character on this device
    Given I emptied the "User ID" field for room "ABCD2345" where this device plays "Ana" and pressed "Join"
    When I cancel
    Then I stay on the home page
    And no new character is created
    And this device still holds the User ID of "Ana"
    And the "User ID" field shows the User ID of "Ana" again

  Scenario Outline: A malformed User ID is caught on the device
    Given the home page shows room code "ABCD2345"
    When I type "<value>" in the "User ID" field and press "Join"
    Then I see "This is not a valid User ID."
    And I stay on the home page
    And the attempt does not count as a wrong User ID for my network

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
    When I type the room code "ABCD2345" and "3F2A9C1E-7B4D-4E8A-9F0C-2D6B1A5E8C47" with "Narrator" chosen and press "Join"
    Then I am in room "ABCD2345" as narrator "Rui"
    And the home page with room code "ABCD2345" later shows "3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47" in the "User ID" field
    And pressing "Join" there later is an ordinary return, without the "Your recovery key" screen

  Scenario: A narrator's User ID switches the role to narrator
    Given narrator "Rui" wrote down his User ID
    And a phone that has never opened the app
    When I choose "Player", type the room code "ABCD2345" and the User ID of "Rui" and press "Join"
    Then "I am" switches to "Narrator"
    And I am in room "ABCD2345" as narrator "Rui"
    And the next time I open the home page "Narrator" is chosen

  Scenario: Create room ignores the field
    Given "Ana" is open on my tablet
    And the home page on my phone shows room code "ABCD2345" and the User ID of "Ana"
    When I press "Create room" as "Bia"
    Then a new room is created with "Bia" as its creator
    And my tablet stays in room "ABCD2345" as "Ana"
    And the User ID of "Ana" still works

  Scenario: A prefilled User ID that another tab already replaced
    Given the home page is open in two tabs, both showing room code "ABCD2345" and the User ID of "Ana"
    And in the first tab I joined as "Ana" and created a new User ID
    When I press "Join" in the second tab
    Then the second tab shows "This key is no longer valid." with a "Join as a new character" button

  Scenario: The field fits a small phone
    Given I use a phone 360 pixels wide
    When I open the home page with room code "ABCD2345" and a User ID in the field
    Then the whole User ID can be read without scrolling sideways
    And "Join" and the round buttons are reachable without scrolling sideways

  Scenario: An old recovery link keeps the role that was selected
    Given "Player" is selected on this device
    When I open an old recovery link of narrator "Rui"
    Then the room code and the User ID are filled in and "Player" stays selected
    When I press "Join"
    Then I am in the room as narrator "Rui" and "Narrator" is selected
