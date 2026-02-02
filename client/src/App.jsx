import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './App.css';

import React, { useState, useEffect, useContext, useRef } from 'react';
import { Container, Toast } from 'react-bootstrap/';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

import { PrivateLayout, PublicLayout, PublicToReviewLayout, ReviewLayout, AddPrivateLayout, EditPrivateLayout, AddPublicLayout, EditPublicLayout, EditReviewLayout, IssueLayout, DefaultLayout, NotFoundLayout, LoginLayout, LoadingLayout, OnlineLayout } from './components/PageLayout';
import { Navigation } from './components/Navigation';

import MessageContext from './messageCtx';
import API from './API';

/*************************************
* HINT: URL for WebSocket connection *
**************************************/
const url = 'ws://localhost:5000'

function App() {

  const [message, setMessage] = useState('');
  // If an error occurs, the error message will be shown in a toast.
  const handleErrors = (err) => {
    let msg = '';
    if (err.error) msg = err.error;
    else if (typeof (err) === "string") msg = String(err);
    else msg = "Error";
    setMessage(msg); // WARN: a more complex application requires a queue of messages. In this example only last error is shown.
  }

  return (
    <BrowserRouter>
      <MessageContext.Provider value={{ handleErrors }}>
        <Container fluid className="App">
          <Routes>
            <Route path="/*" element={<Main />} />
          </Routes>
          <Toast show={message !== ''} onClose={() => setMessage('')} delay={4000} autohide>
            <Toast.Body>{message}</Toast.Body>
          </Toast>
        </Container>
      </MessageContext.Provider>
    </BrowserRouter>
  )
}

function Main() {

  // This state is used for displaying a LoadingLayout while we are waiting an answer from the server.
  const [loading, setLoading] = useState(true);
  // This state keeps track if the user is currently logged-in.
  const [loggedIn, setLoggedIn] = useState(false);
  // This state contains the user's info.
  const [user, setUser] = useState(null);
  // This state contains the possible selectable filters.
  const [filters, setFilters] = useState({});

  /*****************************************************************
  * HINT: use this state to update the online list REACT component *
  ******************************************************************/
  const [onlineList, setOnlineList] = useState([]);
  //This state contains the Film Manager resource.
  const [filmManager, setFilmManager] = useState({});

  // Error messages are managed at context level (like global variables)
  const { handleErrors } = useContext(MessageContext);

  const location = useLocation();

  // WebSocket ref and reconnection state
  const socket = useRef(null);
  const reconnectTimeout = useRef(null);
  const reconnectDelay = useRef(1000); // Start with 1 second, exponential backoff
  const shouldReconnect = useRef(true); // Guard against reconnect after unmount

  // Last will association state
  const [hasLastWill, setHasLastWill] = useState(null);  // null=unknown, true/false
  const hasLastWillRef = useRef(hasLastWill); // Ref for use inside WS callbacks
  const associationInProgress = useRef(false);
  const isAssociatedRef = useRef(false); // True when current WS is associated (volatile per-connection)

  // Logout ACK handling (reliable clean logout)
  const logoutAckResolver = useRef(null); // function to resolve the pending ack promise

  // Keep ref in sync with state
  useEffect(() => { hasLastWillRef.current = hasLastWill; }, [hasLastWill]);

  //Film manager resource retrieval
  useEffect(() => {
    API.getFilmManager().then(fm => { setFilmManager(fm); sessionStorage.setItem('filmManager', JSON.stringify(fm)); console.log(JSON.parse(sessionStorage.getItem('filmManager'))) });
  },
    []);

  /**
   * Ensure last will is associated with current WebSocket connection.
   * Called on login and WS reconnect. Includes guards for:
   * - Not authenticated or WS not ready
   * - Already in progress (single-flight)
   */
  const ensureLastWillAssociated = async (userObj = null) => {
    // Use passed user object or fall back to state
    const currentUser = userObj || user;
    
    // Guard: not authenticated or WS not ready
    if (!currentUser || !socket.current || socket.current.readyState !== WebSocket.OPEN) {
      return;
    }

    // Guard: already associated for this WS connection
    if (isAssociatedRef.current) {
      return;
    }

    // Guard: already in progress (single-flight) - cleared when result received
    if (associationInProgress.current) {
      console.log('Last will association already in progress, skipping');
      return;
    }
    associationInProgress.current = true;

    try {
      // Use ref to get latest hasLastWill value
      let lwExists = hasLastWillRef.current;
      if (lwExists === null) {
        try {
          await API.getLastWill(currentUser);
          lwExists = true;
          setHasLastWill(true);
        } catch (err) {
          if (err.status === 404) {
            lwExists = false;
            setHasLastWill(false);
          } else {
            throw err;
          }
        }
      }

      // No last will → nothing to associate
      if (!lwExists) {
        console.log('No last will set, nothing to associate');
        associationInProgress.current = false; // Clear here since we're not sending
        return;
      }

      // Get code and send association
      const { code } = await API.getUserWsCode(currentUser);
      socket.current.send(JSON.stringify({
        typeMessage: 'user_ws_associate',
        code: code
      }));
      console.log('Last will association request sent');
      // associationInProgress cleared when user_ws_associate_result received
    } catch (err) {
      console.error('Association failed:', err);
      associationInProgress.current = false; // Clear on error
      // Only alert for non-404 errors (404 = no last will, which is OK)
      if (err.status !== 404) {
        handleErrors({ error: `Last will association failed: ${err.error || err.message || err}` });
      }
    }
    // NOTE: Do NOT clear associationInProgress in finally - wait for result
  };

  // WebSocket management with reconnection
  useEffect(() => {
    const connectWebSocket = () => {
      console.log("Creating WebSocket connection to " + url);
      const ws = new WebSocket(url);

      ws.onopen = () => {
        console.log("WebSocket connected");
        reconnectDelay.current = 1000; // Reset backoff on successful connection
        // New connection => association state is volatile, must be redone
        isAssociatedRef.current = false;
        // Auto-associate last will if user is logged in
        ensureLastWillAssociated();
      };

      ws.onerror = (error) => {
        console.log(`WebSocket error: ${error}`);
      };

      ws.onclose = () => {
        console.log('WebSocket closed');
        // Clear association state since socket is gone
        associationInProgress.current = false;

        // Guard: don't reconnect after unmount
        if (!shouldReconnect.current) {
          console.log('Component unmounted, not reconnecting');
          return;
        }

        // Exponential backoff: 1s, 2s, 4s, 8s, ... up to 30s max
        const delay = Math.min(reconnectDelay.current, 30000);
        console.log(`Reconnecting in ${delay}ms...`);
        reconnectTimeout.current = setTimeout(() => {
          reconnectDelay.current = reconnectDelay.current * 2;
          connectWebSocket();
        }, delay);
      };

      ws.onmessage = (e) => {
        console.log('WebSocket message received:', e.data.toString());
        try {
          const datas = JSON.parse(e.data.toString());

          if (datas.typeMessage == "login") {
            setOnlineList(currentArray => {
              var newArray = [...currentArray];
              let flag = 0;
              for (var i = 0; i < newArray.length; i++) {
                if (newArray[i].userId == datas.userId) {
                  flag = 1;
                }
              }
              if (flag == 0) {
                newArray.push(datas);
                return newArray;
              } else {
                return newArray;
              }
            });
          }

          if (datas.typeMessage == "logout") {
            setOnlineList(currentArray => {
              var newArray = [...currentArray];
              for (var i = 0; i < newArray.length; i++) {
                if (newArray[i].userId == datas.userId) {
                  newArray.splice(i, 1);
                }
              }
              return newArray;
            });
          }

          if (datas.typeMessage == "update") {
            setOnlineList(currentArray => {
              let flag = 0;
              var newArray = [...currentArray];
              for (var i = 0; i < newArray.length; i++) {
                if (newArray[i].userId == datas.userId) {
                  flag = 1;
                  newArray[i] = datas;
                  return newArray;
                }
              }
              if (flag == 0)
                newArray.push(datas);
              return newArray;
            });
          }

          // Handle Last Will messages
          if (datas.typeMessage == "user_ws_associate_result") {
            // Clear single-flight guard now that we have a result
            associationInProgress.current = false;

            if (datas.ok) {
              console.log("Last will associated successfully");
              // Mark associated for this WS connection
              isAssociatedRef.current = true;
            } else {
              console.log(`Last will association failed: ${datas.reason}`);
              // Alert user about failure
              handleErrors({ error: `Last will not active: ${datas.reason}` });
            }
          }

          if (datas.typeMessage == "lastwill") {
            // Show last will notification to user
            alert(`Last Will from ${datas.userName}: ${datas.message}`);
          }

          if (datas.typeMessage == "logout_intent_ack") {
            console.log("Server acknowledged logout intent, last will suppressed");
            // Resolve the pending ACK promise (if any)
            if (logoutAckResolver.current) {
              logoutAckResolver.current(true);
              logoutAckResolver.current = null;
            }
          }

        } catch (error) {
          console.log('WebSocket message parse error:', error);
        }
      };

      socket.current = ws;
    };

    connectWebSocket();

    // Cleanup on unmount
    return () => {
      shouldReconnect.current = false; // Prevent reconnect after unmount
      if (reconnectTimeout.current) {
        clearTimeout(reconnectTimeout.current);
      }
      if (socket.current) {
        socket.current.close();
      }
    };
  }, []); // Empty deps - WS created once, uses refs for latest state

  useEffect(() => {
    const init = async () => {
      setLoading(true);

      // Define filters 
      const filters = ['private', 'public', 'public/to_review', 'online'];
      setFilters(filters);

      if (sessionStorage.getItem('user') != undefined) {
        setUser(sessionStorage.getItem('user'));
        setLoggedIn(true);
        setLoading(false);
      } else {
        setUser(null);
        setLoggedIn(false);
        setLoading(false);
      }
    };
    init();
  }, []);  // This useEffect is called only the first time the component is mounted.

  /**
   * This function handles the login process.
   * It requires a email and a password inside a "credentials" object.
   */
  const handleLogin = async (filmManager, credentials) => {
    try {
      const user = await API.logIn(filmManager, credentials);
      sessionStorage.setItem('user', JSON.stringify(user))
      sessionStorage.setItem('userId', user.id);
      sessionStorage.setItem('username', user.name);
      sessionStorage.setItem('email', user.email);
      setUser(user);
      setLoggedIn(true);

      // Reset hasLastWill to unknown, then trigger association
      setHasLastWill(null);
      // Trigger association immediately, passing user object explicitly
      ensureLastWillAssociated(user);

    } catch (err) {
      // error is handled and visualized in the login form, do not manage error, throw it
      throw err;
    }
  };

  /**
   * This function handles the logout process.
   */
  const handleLogout = async (filmManager) => {
    // Reliable clean logout:
    // 1) Send logout_intent on WS
    // 2) Wait for logout_intent_ack (or timeout)
    // 3) Perform REST logout
    if (socket.current && socket.current.readyState === WebSocket.OPEN) {
      // Create an ACK promise that will be resolved by onmessage handler
      const ackPromise = new Promise((resolve) => {
        logoutAckResolver.current = resolve;
      });

      // Send logout intent
      socket.current.send(JSON.stringify({ typeMessage: 'logout_intent' }));

      // Wait for ACK, but don't block forever (1 second timeout)
      const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(false), 1000));
      await Promise.race([ackPromise, timeoutPromise]);

      // Cleanup resolver if timeout happened (avoid leaking)
      logoutAckResolver.current = null;
    }

    await API.logOut(filmManager);

    setLoggedIn(false);
    setUser(null);
    setHasLastWill(null);  // Reset last will state on logout
    // Clear volatile association state
    isAssociatedRef.current = false;
    associationInProgress.current = false;
    sessionStorage.removeItem('user');
    sessionStorage.removeItem('userId');
    sessionStorage.removeItem('username');
    sessionStorage.removeItem('email');
  };




  return (
    <>
      <Navigation logout={handleLogout} user={user} loggedIn={loggedIn} filmManager={JSON.parse(sessionStorage.getItem('filmManager'))} userId={user?.id || parseInt(sessionStorage.getItem('userId'))} socket={socket.current} setHasLastWill={setHasLastWill} isAssociatedRef={isAssociatedRef} />

      <Routes>
        <Route path="/" element={
          loading ? <LoadingLayout />
            : loggedIn ? <DefaultLayout filters={filters} onlineList={onlineList} />
              : <Navigate to="/login" replace state={location} />
        } >
          <Route index element={<PrivateLayout filmManager={JSON.parse(sessionStorage.getItem('filmManager'))} />} />
          <Route path="private" element={<PrivateLayout filmManager={JSON.parse(sessionStorage.getItem('filmManager'))} />} />
          <Route path="private/add" element={<AddPrivateLayout filmManager={JSON.parse(sessionStorage.getItem('filmManager'))} />} />
          <Route path="private/edit/:filmId" element={<EditPrivateLayout />} />
          <Route path="public" element={<PublicLayout filmManager={JSON.parse(sessionStorage.getItem('filmManager'))} />} />
          <Route path="public/add" element={<AddPublicLayout filmManager={JSON.parse(sessionStorage.getItem('filmManager'))} />} />
          <Route path="public/edit/:filmId" element={<EditPublicLayout />} />
          <Route path="public/:filmId/reviews" element={<ReviewLayout />} />
          <Route path="public/:filmId/reviews/complete" element={<EditReviewLayout />} />
          <Route path="public/:filmId/issue" element={<IssueLayout filmManager={JSON.parse(sessionStorage.getItem('filmManager'))} />} />
          <Route path="public/to_review" element={<PublicToReviewLayout onlineList={onlineList} filmManager={JSON.parse(sessionStorage.getItem('filmManager'))} user={JSON.parse(sessionStorage.getItem('user'))} />} />
          <Route path="online" element={<OnlineLayout onlineList={onlineList} />} />
          <Route path="*" element={<NotFoundLayout />} />
        </Route>

        <Route path="/login" element={<LoginLayout login={handleLogin} filmManager={JSON.parse(sessionStorage.getItem('filmManager'))} />} />
      </Routes>
    </>
  );
}

export default App;
