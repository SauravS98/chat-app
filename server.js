const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

app.use(express.static('public'));
app.use(express.json());

// DB
mongoose.connect('mongodb://localhost:27017/chatapp')
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.log(err));

// Models
const Message = require('./models/message');
const User = require('./models/user');

// Users list
let users = [];

/* ================= AUTH ================= */

// REGISTER
app.post('/register', async (req, res) => {
  const { username, password } = req.body;

  const hashed = await bcrypt.hash(password, 10);

  const user = new User({ username, password: hashed });
  await user.save();

  res.send("User registered");
});

// LOGIN
app.post('/login', async (req, res) => {
  const { username, password } = req.body;

  const user = await User.findOne({ username });
  if (!user) return res.status(400).send("User not found");

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).send("Wrong password");

  const token = jwt.sign({ id: user._id }, "secret");

  res.json({ token });
});

/* ================= SOCKET ================= */

io.on('connection', (socket) => {
  console.log('User connected');

  // JOIN
  socket.on('join', (username) => {
    socket.username = username;
    users.push(username);
    io.emit('users', users);
  });

  // LOAD OLD MESSAGES
  socket.on('load messages', async () => {
    const messages = await Message.find().sort({ createdAt: 1 }).limit(50);
    socket.emit('old messages', messages);
  });

  // CHAT MESSAGE
  socket.on('chat message', async (data) => {
    const message = new Message({
      user: data.user,
      text: data.text
    });

    await message.save();

    io.emit('chat message', {
      user: data.user,
      text: data.text,
      time: message.createdAt
    });
  });

  // TYPING
  socket.on('typing', (username) => {
    socket.broadcast.emit('typing', username);
  });

  // DISCONNECT
  socket.on('disconnect', () => {
    users = users.filter(user => user !== socket.username);
    io.emit('users', users);
  });
});

server.listen(3000, () => {
  console.log('Server running at http://localhost:3000');
});