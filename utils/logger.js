import chalk from 'chalk';

class Logger {
    constructor(level = 'info') {
        this.level = level;
        this.levels = {
            'debug': 0,
            'info': 1,
            'warn': 2,
            'error': 3
        };
    }

    debug(message, data = {}) {
        if (this.levels[this.level] <= this.levels.debug) {
            const timestamp = new Date().toISOString();
            console.log(chalk.gray(`${timestamp} [DEBUG] ${message}`), data);
        }
    }

    info(message, data = {}) {
        if (this.levels[this.level] <= this.levels.info) {
            const timestamp = new Date().toISOString();
            console.log(chalk.blue(`${timestamp} [INFO] ${message}`), data);
        }
    }

    success(message, data = {}) {
        if (this.levels[this.level] <= this.levels.info) {
            const timestamp = new Date().toISOString();
            console.log(chalk.green(`${timestamp} [SUCCESS] ${message}`), data);
        }
    }

    warn(message, data = {}) {
        if (this.levels[this.level] <= this.levels.warn) {
            const timestamp = new Date().toISOString();
            console.log(chalk.yellow(`${timestamp} [WARN] ${message}`), data);
        }
    }

    error(message, data = {}) {
        if (this.levels[this.level] <= this.levels.error) {
            const timestamp = new Date().toISOString();
            console.log(chalk.red(`${timestamp} [ERROR] ${message}`), data);
        }
    }
}

let logger;

export function createLogger(options = {}) {
    logger = new Logger(options.level || 'info');
    return logger;
}

export function getLogger() {
    if (!logger) {
        logger = new Logger();
    }
    return logger;
}

export { Logger };