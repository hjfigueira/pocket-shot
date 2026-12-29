Feature: Public rules pages
  As someone looking for a one page RPG
  I want to read the rules before opening the app
  So that I can decide to play and create a room

  Portuguese is at "/regras" and English at "/rules".

  Scenario Outline: Reading the rules
    When I open "<address>"
    Then I read the whole rules in <language>
    And I see "<button>" above and below them

    Examples:
      | address | language   | button         |
      | /regras | Portuguese | Criar uma sala |
      | /rules  | English    | Create a room  |

  Scenario: Without JavaScript
    Given JavaScript is off
    When I open "/rules"
    Then I read the whole rules

  Scenario: Changing the language
    When I follow the link to Portuguese on "/rules"
    Then I am on "/regras"

  Scenario: Creating a room from the rules
    When I press "Create a room" on "/rules"
    Then I see the home screen with "Create a room" open
    And no room exists until I give my name and press "Create room"

  Scenario: The language carries over
    Given a device with no chosen language
    When I press "Criar uma sala" on "/regras"
    Then the home screen is in Portuguese

  Scenario: A chosen language stays
    Given a device where I chose English
    When I press "Criar uma sala" on "/regras"
    Then the home screen is in English

  Scenario: From the home screen
    When I follow "Rules" on the home screen
    Then I see the rules page in the language of the app

  Scenario: On a small phone
    Given a phone 360 px wide
    When I open "/rules"
    Then nothing is cut or scrolls sideways

  Scenario: Search engines
    Given the server knows its public address
    When a search engine reads "/rules"
    Then it may index the page and finds its Portuguese version
    And the sitemap lists the home screen and both rules pages

  Scenario: Offline after reading the rules
    Given I opened the home screen and then "/rules"
    When I open "/" without a connection
    Then I see the home screen, not the rules
