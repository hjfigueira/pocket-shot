Feature: Install and app QR buttons on the home page
  As someone with Pocket Shot open
  I want quick buttons to install the app and to show its QR code
  So that I can keep it on my phone and people at the table can open it without typing the address

  Both are round buttons on the name step, the first step of the home page (see "Home screen in steps").
  No other step shows them.

  Scenario: The QR button is always there
    When I open the home page
    Then I see a round "Show app QR" button under "Continue"
    And no QR code is shown

  Scenario: The round buttons are on the name step only
    Given this browser can install the app
    When I go on to the choice, join and create steps
    Then I do not see "Show app QR" or "Install app" on any of them

  Scenario: Showing the QR code
    Given I am on the home page
    When I press "Show app QR"
    Then a QR code of the app's address covers the whole screen
    And I see the address written below it

  Scenario: Scanning it opens the home page
    Given the app QR code is shown
    When someone scans it
    Then the name step opens on their device
    And it does not join any room

  Scenario Outline: Closing the QR code
    Given the app QR code is shown
    When I <action>
    Then the QR code is gone and I am back on the home page

    Examples:
      | action                |
      | press "Close"         |
      | tap anywhere on it    |
      | press the Escape key  |

  Scenario: The install button appears only when the app can be installed
    Given the app is not installed and this browser can install it
    When I open the home page
    Then I see a round "Install app" button next to the QR button

  Scenario: The install button is hidden once installed
    Given the app is already installed
    When I open the home page
    Then I do not see the "Install app" button

  Scenario: Installing the app
    Given I see the "Install app" button
    When I press it
    Then the browser asks me to install Pocket Shot
    When I accept
    Then the "Install app" button disappears

  Scenario: Installing on iPhone or iPad
    Given I use Safari on an iPhone or iPad
    When I press "Install app"
    Then the whole screen explains how to add Pocket Shot with Share and "Add to Home Screen"
