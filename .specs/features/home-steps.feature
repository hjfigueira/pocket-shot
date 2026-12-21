Feature: Home screen in steps
  As a player or narrator
  I want the home screen to ask one thing at a time
  So that I see only what I need to join or create a room

  The steps are: the name step (your name), the choice step ("What do you want to do?"), and then the join step
  ("Join a room") or the create step ("Create a room").
  Every step has the app name and the PT/EN switch on top. Every step but the name step has "Back".
  A name is always required. Name, role, room code and typed User ID are kept while moving between steps; a reload
  keeps only the name, the role and this device's own User ID.
  The name step lists Recent rooms when this device has them; a tap enters that room.
  The join step has no role choice. It asks for the role this device had last in that room; without one, for narrator
  when this device holds a narrator key of the room (from a narrator link), else for player. The role a User ID
  already has in the room always wins.
  "This device knows my name" means that a name was saved here before.
  "Back" in quotes is the button on the screen; browser Back is also the Android back gesture.
  The "User ID" field is described in "User ID field on the home screen", the round buttons in "Install and app QR
  buttons on the home page".
  All texts exist in Portuguese and English.

  Background:
    Given a room "ABCD2345" with narrator "Rui"

  # The steps

  Scenario: A new device starts by asking the name
    Given a phone that has never opened the app
    When I open the app
    Then I see the empty "Your name" field and the button "Continue"
    And I do not see a role, a room code, a User ID, "Join" or "Create room"

  Scenario: The app always opens on the name step, with my name filled in
    Given this device knows my name "Ana" and has Recent rooms
    When I open the app
    Then I see the name step with "Ana" in the "Your name" field

  Scenario Outline: A name is needed to continue
    Given I am on the name step
    When I enter <name> as my name and press "Continue"
    Then a black pop-up on top says "Type your name to continue." and goes away by itself
    And I am still on the name step with the cursor in the "Your name" field

    Examples:
      | name        |
      | nothing     |
      | only spaces |

  Scenario: Continuing to the choice step
    Given I typed the name "Ana" on the name step
    When I press "Continue"
    Then I see "What do you want to do?"
    And I see "Join a room" with the hint "With a room code, or back to a room you played"
    And below it "Create a room" with the hint "Start a new game and invite others"

  Scenario: The join step asks only what joining needs
    Given I am on the choice step as "Ana"
    When I press "Join a room"
    Then I see the title "Join a room" and the text "Your name: Ana"
    And I see "Room code", "I already have a User ID" and "Join", in this order
    And I do not see "I am the", a User ID field or "Create room"

  Scenario: The create step asks only what creating needs
    Given I am on the choice step as "Bia"
    When I press "Create a room"
    Then I see the title "Create a room" and the text "Your name: Bia"
    And I see "Create as" with "Narrator" and "Player", and the button "Create room"
    And I do not see a room code, a User ID or Recent rooms

  Scenario Outline: Creating a room as the chosen role
    Given I am on the create step as "Bia"
    When I choose "<role>" under "Create as" and press "Create room"
    Then I am in a new room as <role> "Bia"

    Examples:
      | role     |
      | Narrator |
      | Player   |

  Scenario: "Player" is chosen on a new device
    Given a phone that has never opened the app
    When I reach the create step
    Then "Player" is chosen

  Scenario: The role chosen last is chosen on the create step
    Given I chose "Narrator" on the create step
    When I go back and open the create step again
    Then "Narrator" is chosen
    And it is still chosen the next time I open the app

  # Recent rooms

  Scenario: Recent rooms are on the first screen
    Given this device knows my name "Ana" and plays "Ana" in room "ABCD2345"
    When I open the app
    Then I see the name step with "Recent rooms" listing "ABCD2345", "Ana" and "player"
    And tapping "ABCD2345" enters room "ABCD2345" as player "Ana"
    And browser Back then shows the join step, and once more the name step

  Scenario: No Recent rooms on the first screen of a device that has not joined any
    Given this device has never joined a room
    When I open the app
    Then I do not see "Recent rooms"

  Scenario: Recent rooms in Portuguese
    Given the app language is Portuguese
    And this device plays "Ana" in room "ABCD2345"
    When I open the app
    Then I see "Salas recentes" on the name step

  Scenario: Recent rooms are at the top of the join step
    Given this device plays "Ana" in room "ABCD2345"
    When I open the join step
    Then I see "Recent rooms" above "Room code", with "ABCD2345", "Ana" and "player"
    And the list shows no User ID

  Scenario: No Recent rooms on a device that has not joined any
    Given this device has never joined a room
    When I open the join step
    Then I do not see "Recent rooms"

  Scenario: Tapping a recent room enters it whatever the form says
    Given this device plays "Ana" in room "ABCD2345"
    And on the join step I typed the room code "WXYZ6789"
    When I tap "ABCD2345" in Recent rooms
    Then I am in room "ABCD2345" as player "Ana"

  Scenario: Removing a room from Recent rooms
    Given Recent rooms shows room "ABCD2345" on the name step or the join step
    When I press ✕ next to it
    Then "ABCD2345" is no longer in Recent rooms
    And I am still on the same step

  # Moving between steps

  Scenario Outline: "Back" and browser Back go to the step before
    Given I opened the app and went on to the <step> step
    When I press <back>
    Then I see the <before> step

    Examples:
      | step   | back         | before |
      | join   | "Back"       | choice |
      | join   | browser Back | choice |
      | create | "Back"       | choice |
      | create | browser Back | choice |
      | choice | "Back"       | name   |
      | choice | browser Back | name   |

  Scenario: Browser Back on the first page leaves the app
    Given the app opened on the name step
    When I press browser Back
    Then I leave the app

  Scenario: "Back" on a step I opened directly
    Given this device knows my name and I opened "/join" directly
    When I press "Back"
    Then I see the choice step
    And pressing browser Back then does not show the join step again

  Scenario Outline: Each step has its own address
    Given this device knows my name "Ana"
    When I open the address "<address>"
    Then I see the <step> step
    And after a reload I still see the <step> step

    Examples:
      | address     | step   |
      | /           | name   |
      | /start      | choice |
      | /join       | join   |
      | /new        | create |
      | /r/ABCD2345 | join   |
      | /unknown    | name   |

  Scenario Outline: Without a saved name every address asks the name first
    Given a phone that has never opened the app
    When I open the address "<address>"
    Then I see the name step
    When I type the name "Ana" and press "Continue"
    Then I see the <step> step

    Examples:
      | address     | step   |
      | /start      | choice |
      | /join       | join   |
      | /new        | create |
      | /r/ABCD2345 | join   |

  Scenario: Browser Back after a link that asked my name
    Given a phone that has never opened the app
    And I opened the room link of "ABCD2345", typed the name "Anna" and pressed "Continue"
    When I press browser Back
    Then I see the name step with "Anna" in the "Your name" field
    And "Continue" opens the join step with room code "ABCD2345" again

  Scenario: What I typed is kept between steps
    Given on the join step I typed a room code and a User ID
    When I go back to the name step, change my name to "Bia" and return to the join step
    Then the room code and the User ID are as I left them
    And I see "Your name: Bia"

  Scenario: Changing the language keeps the step and what I typed
    Given I typed a room code and a User ID on the join step
    When I press "PT"
    Then I see the join step in Portuguese with the same room code and User ID

  Scenario: A reload forgets a typed room code and User ID
    Given I typed a room code and another person's User ID at "/join"
    When I reload the page
    Then I see the join step with an empty room code
    And the User ID field is closed and holds this device's User ID
    And my name and role are kept

  Scenario: What I typed never shows in the address
    Given I typed my name, a room code and a User ID
    When I move between the steps
    Then the address bar never contains my name, the room code or the User ID

  Scenario: The steps work when the browser stores nothing
    Given my browser blocks storage
    When I type the name "Ana", press "Continue" and open the join step
    Then I see "Your name: Ana" and can join room "ABCD2345"

  # Links

  Scenario: A room link opens the filled join step
    Given this device knows my name "Ana"
    When I open the room link of "ABCD2345"
    Then I see the join step with room code "ABCD2345"
    And I am not in the room until I press "Join"
    And after a reload the room code is still filled in

  Scenario: A narrator link joins as narrator
    Given this device knows my name "Caio"
    When I open a narrator link of room "ABCD2345"
    Then I see the join step with room code "ABCD2345"
    And the address bar no longer contains the narrator key
    When I press "Join"
    Then I am in room "ABCD2345" as narrator "Caio"

  Scenario: A narrator link still works after asking my name
    Given a phone that has never opened the app
    When I open a narrator link of room "ABCD2345"
    Then I see the name step and the address bar does not contain the narrator key
    When I type the name "Caio" and press "Continue"
    Then I see the join step with room code "ABCD2345"
    When I press "Join"
    Then I am in room "ABCD2345" as narrator "Caio"

  Scenario Outline: A narrator link that no longer works lets me in as a player
    Given a narrator made a new narrator link of room "ABCD2345", so the one I have no longer works
    And the app language is <language>
    When I open my old link and press "Join" as "Caio"
    Then I am in room "ABCD2345" as player "Caio" with my sheet
    And I see "<notice>", after closing the "Your User ID" screen if it opened
    And joining room "ABCD2345" again enters as player "Caio" without that notice

    Examples:
      | language   | notice                                                      |
      | English    | The narrator link no longer works. You joined as a player.  |
      | Portuguese | O link de narrador não vale mais. Você entrou como jogador. |

  Scenario Outline: A link pasted into a tab that already shows that room's address
    Given this device knows my name and a tab shows <screen> of room "ABCD2345"
    When I paste <link> of room "ABCD2345" into the address bar of that tab
    Then I see the join step with room code "ABCD2345" and <filled>
    And the address bar no longer contains the key
    And browser Back never brings the key back to the address bar

    Examples:
      | screen                 | link                 | filled                                       |
      | the filled join step   | a narrator link      | the User ID field still closed               |
      | the filled join step   | an old recovery link | the link's key in the open User ID field     |
      | the inside of the room | a narrator link      | the User ID field still closed               |
      | the inside of the room | an old recovery link | the link's key in the open User ID field     |

  # Coming back from a room

  Scenario: "Leave room" opens the join step
    Given I entered room "ABCD2345" from the join step
    When I choose "Leave room" in the menu
    Then I see the join step with an empty room code, this device's User ID and "ABCD2345" in Recent rooms
    And I see no notice
    And pressing browser Back shows the choice step

  Scenario Outline: Browser Back in a room leaves it
    Given I entered a room <from>
    When I press browser Back
    Then I am no longer in the room and see the join step
    And pressing browser Back again shows the choice step

    Examples:
      | from                                                 |
      | with "Join"                                          |
      | from Recent rooms on the join step                   |
      | with "Create room"                                   |
      | with the User ID of its narrator                     |

  Scenario: Browser Back leaves the app when the room link was the first page
    Given I opened the room link of "ABCD2345" as the first page and pressed "Join"
    When I press browser Back
    Then I leave the app

  Scenario: Browser Back takes only this tab out of the room
    Given "Ana" is open in room "ABCD2345" in two tabs and on my tablet
    When I press browser Back in the first tab
    Then the second tab and the tablet stay in the room as "Ana"

  Scenario Outline: My last sheet change is kept when I leave
    Given I am in room "ABCD2345" as "Ana"
    When I change my notes to "Owes Rui a favour" and at once <leave>
    Then narrator "Rui" sees "Owes Rui a favour" in the notes of "Ana"

    Examples:
      | leave               |
      | press browser Back  |
      | choose "Leave room" |

  Scenario Outline: An address never enters a room by itself
    Given <situation>
    When I <action>
    Then I see the join step with room code "ABCD2345"
    And I am not in the room until I press "Join"

    Examples:
      | situation                                 | action                |
      | I am in room "ABCD2345"                   | reload the page       |
      | I left room "ABCD2345" with browser Back  | press browser Forward |

  Scenario: A notice shows on the join step until I change step
    Given I am in room "ABCD2345" as "Ana"
    When narrator "Rui" deletes character "Ana"
    Then I see the join step with "The narrator removed you from the room." on top
    When I press "Back"
    Then I no longer see the notice, also when I return to the join step

  # Errors and waiting

  Scenario: Joining without a full room code
    Given I am on the join step with an empty room code
    When I press "Join"
    Then I see "The code has 8 characters (or 6 for older rooms)." under "Join"
    And a screen reader announces it

  Scenario: A room that cannot be created
    Given the server cannot create rooms right now
    When I press "Create room"
    Then I see "Could not create a room right now." under "Create room"
    And a screen reader announces it
    And I am still on the create step and can press "Create room" again

  Scenario: An error goes when I change step
    Given I see an error on the join step
    When I press "Back" and then "Join a room"
    Then I no longer see the error

  Scenario: "Create room" cannot be pressed twice
    Given I pressed "Create room" and the answer has not come yet
    When I press "Create room" again, also after changing the language
    Then only one room is created

  Scenario Outline: An answer to "Create room" that comes after I left the step
    Given I pressed "Create room" and went back to the choice step before the answer
    When <answer>
    Then I still see the choice step
    And I see no error and no new room in Recent rooms

    Examples:
      | answer                      |
      | the room is created         |
      | the room cannot be created  |

  # Keyboard, focus and size

  Scenario: Enter in the name field continues
    Given I typed the name "Ana" on the name step
    When I press Enter
    Then I see the choice step

  Scenario Outline: Enter in the join step's fields joins
    Given I am on the join step with room code "ABCD2345" and the User ID field open
    When I press Enter in the "<field>" field
    Then I am in room "ABCD2345"

    Examples:
      | field     |
      | Room code |
      | User ID   |

  Scenario: A step change moves the focus to the new title
    When I go from one step to another
    Then the focus is on the title of the new step, so a screen reader announces it
    And the phone's keyboard does not open

  Scenario: Nothing takes the focus when the app opens
    When I open the app on any step
    Then no field or title has the focus

  Scenario Outline: An open question closes without an answer when I go back
    Given I am <place> and "<question>" is asking me to confirm
    When I press browser Back
    Then the question is gone
    And this device's User ID is the same as before

    Examples:
      | place                | question            |
      | on the join step     | Forget this User ID |
      | in room "ABCD2345"   | Change my User ID   |

  Scenario: The app QR code closes when the step changes
    Given I went back from the choice step to the name step with browser Back and opened "Show app QR"
    When I press browser Forward
    Then I see the choice step without the QR code

  Scenario: The steps fit a small phone
    Given I use a phone 360 pixels wide and 640 pixels high
    When I go through all four steps, in Portuguese and in English
    Then no step scrolls sideways
    And the choice step fits without scrolling
    And the name step fits without scrolling when it has no Recent rooms, and scrolls vertically when it does
    And every button that changes step is at least 44 pixels high

  Scenario Outline: The steps in Portuguese
    Given the app language is Portuguese
    When I open the <step> step
    Then I see <texts>

    Examples:
      | step   | texts                                                                                              |
      | name   | "Seu nome" and "Continuar"                                                                         |
      | choice | "O que você quer fazer?" and "Voltar"                                                              |
      | choice | "Entrar numa sala" with "Com o código da sala, ou de volta a uma sala onde já jogou"               |
      | choice | "Criar uma sala" with "Comece um jogo novo e convide os outros"                                    |
      | join   | "Entrar numa sala", "Seu nome: Ana", "Código da sala", "Já tenho um ID de usuário" and "Entrar"    |
      | create | "Criar uma sala", "Seu nome: Ana", "Criar como", "Narrador", "Jogador" and "Criar sala"            |
