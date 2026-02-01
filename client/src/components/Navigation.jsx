import React, { useState } from 'react';
import 'bootstrap-icons/font/bootstrap-icons.css';

import { Navbar, Nav, Form, Button } from 'react-bootstrap';
import { Link, NavLink } from 'react-router-dom';
import { LogoutButton } from './Auth';
import { LastWillModal } from './LastWillModal';

const Navigation = (props) => {

  const [showLastWill, setShowLastWill] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
  }

  return (
    <>
      <Navbar bg="primary" expand="sm" variant="dark" fixed="top" className="navbar-padding">
        <Link to="/">
          <Navbar.Brand>
            <i className="bi bi-collection-play icon-size" /> Film Manager
          </Navbar.Brand>
        </Link>
        <Nav className="my-2 my-lg-0 mx-auto d-sm-block" aria-label="Quick search" />
        <Nav className="ml-md-auto">
          <Navbar.Text className="mx-2">
            {props.user && props.user.name && `Welcome, ${props.user.name}!`}
          </Navbar.Text>
          <Form className="mx-2 d-flex gap-2">
            {props.loggedIn && (
              <Button
                variant="outline-light"
                onClick={() => setShowLastWill(true)}
                title="Last Will"
              >
                <i className="bi bi-envelope-exclamation"></i> Last Will
              </Button>
            )}
            {props.loggedIn ? <LogoutButton logout={props.logout} filmManager={props.filmManager} /> : <></>}
          </Form>
        </Nav>
      </Navbar>

      {props.loggedIn && (
        <LastWillModal
          show={showLastWill}
          onHide={() => setShowLastWill(false)}
          userId={props.userId}
          socket={props.socket}
          setHasLastWill={props.setHasLastWill}
          isAssociatedRef={props.isAssociatedRef}
        />
      )}
    </>
  );

}

export { Navigation }; 