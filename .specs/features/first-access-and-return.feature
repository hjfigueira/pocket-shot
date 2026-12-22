Feature: First access and return
  As a player
  I want the app to know whether I am new or coming back
  So that I am in my room with as few steps as possible

  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"

  # First access

  Scenario: A room link asks only my name
    Given a phone that has never opened the app
    When I open the link of room "ABCD2345"
    Then I see "Join room ABCD2345", the empty "Your name" field and "Join"
    And I do not see a room code field or a User ID field
    When I type "Ana" and press "Join"
    Then I am in room "ABCD2345" as player "Ana"

  Scenario: A room link needs a name
    Given I opened the link of room "ABCD2345" on a new phone
    When I press "Join" without a name
    Then I see "Type your name to continue."
    And I am still on the same screen

  Scenario: Creating a room with no saved name
    Given a phone that has never opened the app
    When I open "/new"
    Then I see the empty "Your name" field above "Create as"

  # Coming back on the same device

  Scenario: The app greets me and offers my last room
    Given this device knows my name "Ana" and I played last in room "ABCD2345"
    When I open the app
    Then I see "Hello, Ana" and the button "Back to ABCD2345"
    When I press "Back to ABCD2345"
    Then I am in room "ABCD2345" as player "Ana"

  Scenario: My other rooms are below
    Given I played last in room "ABCD2345" and before that in room "WXYZ6789"
    When I open the app
    Then "Recent rooms" lists "WXYZ6789" and not "ABCD2345"

  Scenario: Going to another room
    Given I see "Hello, Ana"
    When I press "Another room"
    Then I see "What do you want to do?"

  Scenario: Removing my last room
    Given I see the button "Back to ABCD2345" and have no other room
    When I press ✕ next to it
    Then I see the name step with "Ana" filled in

  Scenario: Changing my name
    Given I see "Hello, Ana"
    When I press "Change name", type "Ana Maria" and press "Continue"
    Then I see "Hello, Ana Maria"
    And in room "ABCD2345" I am still "Ana"

  Scenario: The link of a room where I already play
    Given this device plays "Ana" in room "ABCD2345"
    When I open the link of room "ABCD2345"
    Then I see "You play as Ana" and "Join", and no name field

  # Coming back on another device

  Scenario: Only my User ID and the room code
    Given a phone that has never opened the app
    And I play "Ana" in room "ABCD2345" on another device
    When I press "I play on another device" on the name step
    Then I see the fields "User ID" and "Room code", and no name field
    When I enter my User ID and "ABCD2345" and press "Join"
    Then I am in room "ABCD2345" as "Ana" with my sheet
    And this device now knows my name "Ana"

  Scenario: From a room link, the code is already filled in
    Given I opened the link of room "ABCD2345" on a new phone
    When I press "I play on another device"
    Then the "Room code" field has "ABCD2345"
    And "Back" returns to "Join room ABCD2345"

  Scenario: A User ID the room does not know
    Given I am on "I play on another device" on a new phone
    When I enter a User ID that has no character in room "ABCD2345" and press "Join"
    Then I see "Your character in this room was not found."
    And this device does not keep that User ID

  Scenario: Forgetting my User ID
    Given this device has a User ID
    When I open "I play on another device" from the join step
    Then I see my User ID and "Forget this User ID"
