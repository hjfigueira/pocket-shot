Feature: Create my character sheet
  As a player who joins a room with a new character
  I want to make my sheet myself
  So that a character I expected but that the room did not know never looks like a fresh sheet without warning

  A new player character has no sheet. Until the player presses "Create my character sheet"
  ("Criar minha ficha"), they see the room, its roll history and that button where the sheet would be,
  and their attribute rolls are off. Pressing the button makes the sheet and shows it.
  Narrators see a player without a sheet as "No sheet yet" ("Sem ficha ainda").
  Rolls from a player without a sheet are refused by the room, whatever the device sends.
  Characters that already have a sheet are not affected.
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"

  Scenario: A new player sees the room and the button, not a sheet
    When I join room "ABCD2345" as a new player named "Ana"
    Then I am in room "ABCD2345" as "Ana"
    And I see the "Create my character sheet" button where the sheet would be
    And I do not see a sheet
    And I can open "Room rolls" and see the rolls of the others

  Scenario: The button in Portuguese
    Given the app language is Portuguese
    When I join room "ABCD2345" as a new player named "Ana"
    Then I see the "Criar minha ficha" button

  Scenario: Attribute rolls are off until the sheet exists
    Given I joined room "ABCD2345" as "Ana" and have not created my sheet
    Then I cannot pick attributes to roll
    And nothing I do sends a roll to the room

  Scenario: Creating the sheet
    Given I joined room "ABCD2345" as "Ana" and have not created my sheet
    When I press "Create my character sheet"
    Then I see an empty sheet with the name "Ana"
    And I no longer see the "Create my character sheet" button
    And I can pick attributes to roll

  Scenario: The sheet I created is kept in the room
    Given I created my sheet in room "ABCD2345" as "Ana" and wrote "Lost a sister" in the notes
    When I open room "ABCD2345" again later
    Then I see my sheet with "Lost a sister" in the notes
    And I do not see the "Create my character sheet" button

  Scenario: Leaving before creating the sheet keeps the character without one
    Given I joined room "ABCD2345" as "Ana" and have not created my sheet
    When I leave the room and open it again
    Then I am "Ana" again
    And I still see the "Create my character sheet" button

  Scenario: Narrators see a player without a sheet
    Given "Ana" joined room "ABCD2345" and has not created her sheet
    When narrator "Rui" looks at the players
    Then "Rui" sees "Ana" marked "No sheet yet"

  Scenario: "No sheet yet" in Portuguese
    Given the app language is Portuguese
    And "Ana" joined room "ABCD2345" and has not created her sheet
    When narrator "Rui" looks at the players
    Then "Rui" sees "Ana" marked "Sem ficha ainda"

  Scenario: Narrators see the sheet as soon as the player creates it
    Given narrator "Rui" sees "Ana" marked "No sheet yet"
    When "Ana" presses "Create my character sheet"
    Then "Rui" sees the sheet of "Ana" without reloading

  Scenario: The room refuses a roll from a player without a sheet
    Given "Ana" joined room "ABCD2345" and has not created her sheet
    When a device of "Ana" sends a roll anyway, for example a tab loaded before this change
    Then no roll of "Ana" appears in "Room rolls"

  Scenario: A sheet brought from the device is not used on joining
    Given this device has a filled sheet saved from earlier
    When I join room "ABCD2345" as a new player named "Ana"
    Then I see the "Create my character sheet" button
    And narrator "Rui" sees "Ana" marked "No sheet yet"

  Scenario: Players who already have a sheet keep it
    Given "Bruno" created his sheet in room "ABCD2345"
    When "Bruno" opens the room again
    Then he sees his sheet and can roll

  Scenario: A deleted character joins again without a sheet
    Given narrator "Rui" deleted character "Ana" with her filled sheet
    When the player opens room "ABCD2345" again with the same User ID
    Then a new character "Ana" joins room "ABCD2345"
    And she sees the "Create my character sheet" button, not her old sheet

  Scenario: Narrators have no sheet and no button
    When I join room "ABCD2345" through a narrator link as "Caio"
    Then I do not see the "Create my character sheet" button
