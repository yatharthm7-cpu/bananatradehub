const valueCmd = require('./value');
const valuesCmd = require('./values');
const changesCmd = require('./changes');
const calcCmd = require('./calc');
const convertCmd = require('./convert');
const tradesCmd = require('./trades');
const middlemanCmd = require('./middleman');
const wflCmd = require('./wfl');
const profileCmd = require('./profile');
const linkCmd = require('./link');
const serverCmd = require('./server');
const adminCmd = require('./admin');
const helpCmd = require('./help');

const ALL_COMMANDS = [
  valueCmd,
  valuesCmd,
  changesCmd,
  calcCmd,
  convertCmd,
  tradesCmd,
  middlemanCmd,
  wflCmd,
  profileCmd,
  linkCmd,
  serverCmd,
  adminCmd,
  helpCmd,
];

function loadCommands() {
  const map = new Map();
  for (const cmd of ALL_COMMANDS) {
    map.set(cmd.data.name, cmd);
  }
  return map;
}

function commandJson() {
  return ALL_COMMANDS.map(cmd => cmd.data.toJSON());
}

module.exports = { ALL_COMMANDS, loadCommands, commandJson };
