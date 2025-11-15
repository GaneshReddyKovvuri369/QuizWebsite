package com.quiz.tests;

import io.github.bonigarcia.wdm.WebDriverManager;
import org.apache.commons.io.FileUtils;
import org.openqa.selenium.*;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.interactions.Actions;
import org.openqa.selenium.logging.LogEntries;
import org.openqa.selenium.logging.LogEntry;
import org.openqa.selenium.logging.LogType;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Selenium quiz automation with logging, screenshots on error and browser console dump.
 *
 * Requirements:
 * - Add logback-classic and commons-io to pom.xml (you provided these).
 * - Add logback.xml into src/main/resources as configured earlier.
 * - Ensure Live Server is running and QUIZ_PATH points to the app.
 */
public class QuizTest {

    // <-- EDIT THIS: URL to your quiz index.html (Live Server recommended)
    private static final String QUIZ_PATH = "http://127.0.0.1:5500/index.html";

    // Logger
    private static final Logger log = LoggerFactory.getLogger(QuizTest.class);

    // Timestamp format for artifacts
    private static final DateTimeFormatter TS = DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss");

    public static void main(String[] args) {
        WebDriverManager.chromedriver().setup();

        // Create driver (add options if you want headless)
        WebDriver driver = new ChromeDriver();
        WebDriverWait wait = new WebDriverWait(driver, Duration.ofSeconds(20));
        Actions actions = new Actions(driver);

        ensureLogsFolder();
        log.info("Test started at {}", LocalDateTime.now());

        try {
            driver.get(QUIZ_PATH);
            log.info("Opened URL: {}", driver.getCurrentUrl());
            log.info("Page title: {}", driver.getTitle());

            // Optional: inject a quiz map if ALL_QUESTIONS exists (so automation can pick correct answers)
            injectQuizMapIfExists(driver);

            // Click start
            try {
                wait.until(ExpectedConditions.elementToBeClickable(By.id("start-btn")));
                clickElement(driver, actions, wait, By.id("start-btn"));
                log.info("Clicked Start Quiz");
            } catch (Exception e) {
                handleException(driver, e, "START_CLICK");
                throw e;
            }

            // Determine total questions from counter
            wait.until(ExpectedConditions.visibilityOfElementLocated(By.id("question-counter")));
            String counterText = driver.findElement(By.id("question-counter")).getText();
            int totalQuestions = extractTotalFromCounter(counterText);
            if (totalQuestions <= 0) totalQuestions = 10;
            log.info("Total questions detected: {}", totalQuestions);

            // Loop each question
            for (int q = 1; q <= totalQuestions; q++) {
                try {
                    wait.until(ExpectedConditions.visibilityOfElementLocated(By.id("question-text")));
                    // wait for any answer option descendant
                    wait.until(ExpectedConditions.presenceOfAllElementsLocatedBy(By.cssSelector("#answer-options *")));

                    String questionText = driver.findElement(By.id("question-text")).getText();
                    log.info("Q{}: {}", q, questionText);

                    // Collect option elements
                    List<WebElement> options = driver.findElements(By.cssSelector("#answer-options > *"));
                    if (options.isEmpty()) {
                        options = driver.findElements(By.cssSelector("#answer-options *"));
                    }
                    log.info("Found {} options", options.size());

                    // Try to get correct index from injected __quiz_map if present
                    Integer correctIndex = getCorrectIndexFromPage(driver, questionText);
                    if (correctIndex != null) {
                        if (correctIndex >= 0 && correctIndex < options.size()) {
                            WebElement choice = options.get(correctIndex);
                            clickElement(driver, actions, wait, choice);
                            log.info("Selected correct option index {} (from __quiz_map)", correctIndex);
                        } else {
                            log.warn("Correct index {} from page is out of bounds for {} options; fallback to default selection", correctIndex, options.size());
                            fallbackSelect(options, driver, actions, wait, q);
                        }
                    } else {
                        // fallback strategy - pick third if exists else last
                        fallbackSelect(options, driver, actions, wait, q);
                    }

                    // small pause for UI to register selection
                    sleepMs(350);

                    // Move to next or submit
                    if (q < totalQuestions) {
                        By nextBy = By.id("nextBtn");
                        if (elementExists(driver, nextBy)) {
                            clickElement(driver, actions, wait, nextBy);
                        } else {
                            // try generic next
                            List<WebElement> nextCandidates = driver.findElements(By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'next') or contains(text(),'›') or contains(text(),'>')]"));
                            if (!nextCandidates.isEmpty()) {
                                clickElement(driver, actions, wait, nextCandidates.get(0));
                            } else {
                                log.warn("Next button not found for Q{} - attempting to wait for counter change", q);
                            }
                        }
                        // wait until counter indicates next question
                        final int expected = q + 1;
                        wait.until(d -> {
                            try {
                                WebElement c = d.findElement(By.id("question-counter"));
                                return c.getText().trim().startsWith("Question " + expected + " ");
                            } catch (Exception ex) {
                                return false;
                            }
                        });
                    } else {
                        // last question -> submit
                        By submitBy = By.id("submitBtn");
                        if (elementExists(driver, submitBy)) {
                            clickElement(driver, actions, wait, submitBy);
                        } else {
                            List<WebElement> submitCandidates = driver.findElements(By.xpath("//button[contains(translate(., 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'submit')]"));
                            if (!submitCandidates.isEmpty()) {
                                clickElement(driver, actions, wait, submitCandidates.get(0));
                            } else {
                                log.warn("Submit button not found on last question");
                            }
                        }
                    }

                    sleepMs(300);

                } catch (Exception e) {
                    handleException(driver, e, "QUESTION_LOOP_Q" + q);
                    // attempt to continue to next question or break out depending on severity
                    // For now, continue to next iteration
                }
            }

            // Wait for results and print
            wait.until(ExpectedConditions.visibilityOfElementLocated(By.id("screen-results")));
            String total = safeGetText(driver, wait, By.id("resTotal"));
            String correct = safeGetText(driver, wait, By.id("resCorrect"));
            String incorrect = safeGetText(driver, wait, By.id("resIncorrect"));
            String percent = safeGetText(driver, wait, By.id("resPercent"));

            log.info("=== Quiz Results ===");
            log.info("Total: {}", total);
            log.info("Correct: {}", correct);
            log.info("Incorrect: {}", incorrect);
            log.info("Percent: {}", percent);

        } catch (Throwable t) {
            handleException(driver, t, "MAIN");
            log.error("Test aborted due to exception: {}", t.getMessage(), t);
        } finally {
            log.info("Test finished at {}", LocalDateTime.now());
            try { Thread.sleep(800); } catch (InterruptedException ignored) {}
            try {
                driver.quit();
            } catch (Exception e) {
                log.warn("Error quitting driver: {}", e.getMessage());
            }
        }
    }

    // ---------------------- Helper Methods ----------------------

    private static void fallbackSelect(List<WebElement> options, WebDriver driver, Actions actions, WebDriverWait wait, int qIndex) {
        try {
            if (options.isEmpty()) {
                log.warn("No options available to select for question {}", qIndex);
                return;
            }
            int pickIndex = options.size() >= 3 ? 2 : (options.size() - 1);
            WebElement choice = options.get(Math.max(0, pickIndex));
            clickElement(driver, actions, wait, choice);
            log.info("Fallback selected option index {} for Q{}", pickIndex, qIndex);
        } catch (Exception e) {
            log.error("Fallback selection failed for Q{}: {}", qIndex, e.getMessage(), e);
        }
    }

    private static void injectQuizMapIfExists(WebDriver driver) {
        try {
            String script =
                    "try {" +
                    "  var arr = window.ALL_QUESTIONS || window.allQuestions || window.ALLQUESTIONS || null;" +
                    "  if (arr && Array.isArray(arr)) {" +
                    "    window.__quiz_map = {};" +
                    "    arr.forEach(function(q){ if(q && q.question !== undefined && q.correct !== undefined) window.__quiz_map[q.question.trim()] = q.correct; });" +
                    "    return true;" +
                    "  }" +
                    "} catch(e) {}" +
                    "return false;";
            Object res = ((JavascriptExecutor) driver).executeScript(script);
            if (res instanceof Boolean && (Boolean) res) {
                log.info("Injected __quiz_map from page ALL_QUESTIONS");
            } else {
                log.info("No global ALL_QUESTIONS array found on page; __quiz_map not injected");
            }
        } catch (Exception e) {
            log.warn("Error injecting quiz map: {}", e.getMessage());
        }
    }

    private static Integer getCorrectIndexFromPage(WebDriver driver, String questionText) {
        try {
            // return null if not present
            String script =
                    "try {" +
                    "  if (window.__quiz_map) {" +
                    "    var key = arguments[0].trim();" +
                    "    return (typeof window.__quiz_map[key] !== 'undefined') ? window.__quiz_map[key] : null;" +
                    "  } else return null;" +
                    "} catch(e) { return null; }";
            Object res = ((JavascriptExecutor) driver).executeScript(script, questionText);
            if (res instanceof Number) {
                return ((Number) res).intValue();
            } else if (res instanceof Long) {
                return ((Long) res).intValue();
            } else {
                return null;
            }
        } catch (Exception e) {
            log.debug("getCorrectIndexFromPage error: {}", e.getMessage());
            return null;
        }
    }

    // click helper by locator (tries Actions then JS fallback)
    private static boolean clickElement(WebDriver driver, Actions actions, WebDriverWait wait, By by) {
        try {
            WebElement el = wait.until(ExpectedConditions.elementToBeClickable(by));
            return clickElement(driver, actions, wait, el);
        } catch (Exception e) {
            try {
                WebElement el = driver.findElement(by);
                ((JavascriptExecutor) driver).executeScript("arguments[0].click();", el);
                return true;
            } catch (Exception ex) {
                log.warn("clickElement fallback by locator failed: {}", ex.getMessage());
                return false;
            }
        }
    }

    // click helper by WebElement (Actions then JS fallback)
    private static boolean clickElement(WebDriver driver, Actions actions, WebDriverWait wait, WebElement el) {
        try {
            wait.until(ExpectedConditions.elementToBeClickable(el));
            actions.moveToElement(el).pause(Duration.ofMillis(120)).click().perform();
            return true;
        } catch (Exception e) {
            try {
                ((JavascriptExecutor) driver).executeScript("arguments[0].click();", el);
                return true;
            } catch (Exception ex) {
                log.error("Click failed for element: {}", ex.getMessage());
                return false;
            }
        }
    }

    private static boolean elementExists(WebDriver driver, By by) {
        try {
            return !driver.findElements(by).isEmpty();
        } catch (Exception e) {
            return false;
        }
    }

    // ---------------------- Logging / Artifacts Helpers ----------------------

    private static void ensureLogsFolder() {
        File d = new File("logs");
        if (!d.exists()) {
            boolean ok = d.mkdirs();
            if (ok) log.info("Created logs folder");
            else log.warn("Unable to create logs folder");
        }
    }

    private static String takeScreenshot(WebDriver driver, String tag) {
        try {
            ensureLogsFolder();
            String ts = LocalDateTime.now().format(TS);
            File src = ((TakesScreenshot) driver).getScreenshotAs(OutputType.FILE);
            String destPath = "logs/screenshot_" + tag + "_" + ts + ".png";
            File dest = new File(destPath);
            FileUtils.copyFile(src, dest);
            log.info("Screenshot saved: {}", destPath);
            return destPath;
        } catch (IOException e) {
            log.error("Screenshot failed: {}", e.getMessage(), e);
            return null;
        } catch (WebDriverException we) {
            log.error("Screenshot not available: {}", we.getMessage());
            return null;
        }
    }

    private static String dumpBrowserConsoleLogs(WebDriver driver, String tag) {
        try {
            ensureLogsFolder();
            String ts = LocalDateTime.now().format(TS);
            String path = "logs/console_" + tag + "_" + ts + ".log";
            StringBuilder sb = new StringBuilder();
            try {
                LogEntries entries = driver.manage().logs().get(LogType.BROWSER);
                for (LogEntry e : entries) {
                    Instant t = Instant.ofEpochMilli(e.getTimestamp());
                    sb.append(t.toString()).append(" ").append(e.getLevel()).append(" ").append(e.getMessage()).append(System.lineSeparator());
                }
            } catch (Exception ex) {
                sb.append("Could not read browser logs: ").append(ex.getMessage()).append(System.lineSeparator());
            }
            FileUtils.writeStringToFile(new File(path), sb.toString(), StandardCharsets.UTF_8);
            log.info("Browser console saved: {}", path);
            return path;
        } catch (IOException io) {
            log.error("Error writing browser logs: {}", io.getMessage(), io);
            return null;
        }
    }

    private static void handleException(WebDriver driver, Throwable t, String stepTag) {
        log.error("Exception at step '{}': {}", stepTag, t.toString(), t);
        try {
            String shot = takeScreenshot(driver, stepTag);
            String console = dumpBrowserConsoleLogs(driver, stepTag);
            log.error("Saved screenshot: {}, console: {}", shot, console);
        } catch (Exception e) {
            log.error("Error while handling exception: {}", e.getMessage(), e);
        }
    }

    private static int extractTotalFromCounter(String text) {
        try {
            if (text == null) return -1;
            String[] parts = text.split("/");
            if (parts.length >= 2) {
                String right = parts[1].trim().replaceAll("[^0-9]", "");
                return Integer.parseInt(right);
            }
        } catch (Exception ignored) {}
        return -1;
    }

    private static String safeGetText(WebDriver driver, WebDriverWait wait, By by) {
        try {
            WebElement el = wait.until(ExpectedConditions.visibilityOfElementLocated(by));
            return el.getText().trim();
        } catch (Exception e) {
            return "";
        }
    }

    private static void sleepMs(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException ignored) {}
    }
}
