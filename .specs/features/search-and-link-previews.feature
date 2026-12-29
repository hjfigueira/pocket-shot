Feature: Search engines and link previews
  As someone looking for a One Page RPG app
  I want to find Pocket Shot and recognise its links
  So that I can start playing

  The app is always called "Pocket Shot"; One Page RPG is the game it is for.

  Scenario: The title and description follow the language
    When I change the language on the home screen
    Then the page title and description change to that language

  Scenario: Only the home screen and the rules pages are indexed
    Given the server knows its public address
    When a search engine reads the home screen
    Then it gets the canonical address
    But a room link tells it not to index the page

  Scenario: Sharing a room link
    Given the server knows its public address
    When I paste a room link in a chat
    Then the preview shows the Pocket Shot image and opens the room, not the home screen

  Scenario: No public address
    Given the server does not know its public address
    Then the canonical address, the preview image and the sitemap are left out
