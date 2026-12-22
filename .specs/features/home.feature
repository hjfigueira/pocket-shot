Feature: Home screen
  As a player or narrator
  I want one screen with "Create a room" and "Join a room"
  So that I never have to guess which way to go

  All texts exist in Portuguese and English. Name, code and User ID never appear in the address.

  Background:
    Given a room "ABCD2345" with narrator "Rui"

  Scenario: The first screen
    Given a phone that has never opened the app
    When I open the app
    Then I see the empty "Your name" field and one closed line with my new User ID
    And I see two boxes, "Create a room" and "Join a room", both closed

  Scenario: Opening the User ID
    When I open the User ID line
    Then I see my whole User ID in a field, "Copy" and "Forget this User ID"
    And the "?" beside the line explains what the User ID is for

  Scenario: Forgetting the User ID
    When I choose "Forget this User ID" and confirm
    Then this device has a new User ID and no recent rooms

  Scenario: One box at a time
    Given "Join a room" is open
    When I press "Create a room"
    Then I see the choice between "Narrator" and "Player", each with a short description
    And I no longer see the room code field

  Scenario: Joining a room for the first time
    Given I typed the name "Ana"
    When I press "Join a room", type "ABCD2345" and press "Join"
    Then I am in room "ABCD2345" as player "Ana"

  Scenario: Entering in order
    Given a phone that has never opened the app
    When I join room "ABCD2345" as "Ana"
    Then I see "Entering room ABCD2345…" until the server answers
    And then "Your User ID", and after "Go to the room" the loaded room

  Scenario: Going back to a recent room
    Given I played "Ana" in room "ABCD2345" on this device
    When I press "Join a room" and tap "ABCD2345"
    Then I am in room "ABCD2345" as "Ana"

  Scenario Outline: Creating a room
    Given I typed the name "Bia"
    When I press "Create a room", choose "<role>" and press "Create room"
    Then I am in a new room as <role> "Bia"

    Examples:
      | role     |
      | Narrator |
      | Player   |

  Scenario: A room created by a player gets its narrator
    Given I created a room as player "Bia"
    When I share "Invite the narrator" and "Rui" opens the link
    Then "Rui" is the narrator of the room
    And I no longer see "Invite the narrator"

  Scenario: A name is needed
    When I create a room, or join one by its code, without a name
    Then I see "Type your name to continue." and I am still on the home screen

  Scenario: Playing on a new device
    Given I play "Ana" in room "ABCD2345" on another device
    When I replace the User ID with mine and join "ABCD2345"
    Then I am "Ana" with my sheet, and this device keeps my User ID

  Scenario: Creating a room with another User ID typed
    Given I replaced the User ID and have not joined a room with it
    When I press "Create room"
    Then I see "To use another ID, first join one of its rooms." and no room is created

  Scenario: A room link
    When I open the link of room "ABCD2345", type "Ana" and press "Join room ABCD2345"
    Then I am in room "ABCD2345" as player "Ana"

  Scenario: A narrator link
    When I open a narrator link of room "ABCD2345", type "Caio" and press "Join room ABCD2345"
    Then I am in room "ABCD2345" as narrator "Caio"
    And no address or history entry holds the narrator key

  Scenario Outline: Leaving a room
    Given I entered room "ABCD2345" from the home screen and just changed my sheet
    When I use <way out>
    Then I see the home screen, and the change to my sheet is kept

    Examples:
      | way out      |
      | "Leave room" |
      | browser Back |

  Scenario: Old addresses
    When I open "/join", "/new", "/start" or "/return"
    Then I see the home screen
