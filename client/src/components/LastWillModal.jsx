import { useState, useEffect } from 'react';
import { Modal, Button, Form, Alert, Spinner } from 'react-bootstrap';
import API from '../API';

function LastWillModal({ show, onHide, userId, socket, setHasLastWill }) {
    const [message, setMessage] = useState('');
    const [currentLastWill, setCurrentLastWill] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    // Load current last will when modal opens
    useEffect(() => {
        if (show && userId) {
            setLoading(true);
            setError('');
            API.getLastWill(userId)
                .then((lw) => {
                    setCurrentLastWill(lw);
                    setMessage(lw?.message || '');
                    setLoading(false);
                })
                .catch((err) => {
                    if (err.status === 404) {
                        setCurrentLastWill(null);
                        setMessage('');
                    } else {
                        setError('Failed to load last will');
                    }
                    setLoading(false);
                });
        }
    }, [show, userId]);

    // Associate last will with WebSocket
    const associateLastWill = async () => {
        try {
            const { code } = await API.getLastWillCode(userId);
            if (socket && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({
                    typeMessage: 'lastwill_associate',
                    code: code
                }));
                return true;
            } else {
                throw new Error('WebSocket not connected');
            }
        } catch (err) {
            console.error('Failed to associate last will:', err);
            return false;
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSuccess('');

        try {
            await API.setLastWill(userId, message.trim());
            setCurrentLastWill({ message: message.trim() });

            // Update cached hasLastWill state in App
            if (setHasLastWill) setHasLastWill(true);

            // Auto-associate with WebSocket
            const associated = await associateLastWill();
            if (associated) {
                setSuccess('Last will saved and associated successfully!');
            } else {
                setSuccess('Last will saved. Association will be attempted when WebSocket reconnects.');
            }
            setLoading(false);
        } catch (err) {
            setError(err.error || 'Failed to save last will');
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        setLoading(true);
        setError('');
        setSuccess('');

        try {
            await API.deleteLastWill(userId);
            setCurrentLastWill(null);
            setMessage('');

            // Update cached hasLastWill state in App
            if (setHasLastWill) setHasLastWill(false);
            setSuccess('Last will deleted successfully!');
            setLoading(false);
        } catch (err) {
            setError(err.error || 'Failed to delete last will');
            setLoading(false);
        }
    };

    const handleClose = () => {
        setError('');
        setSuccess('');
        onHide();
    };

    return (
        <Modal show={show} onHide={handleClose} centered>
            <Modal.Header closeButton>
                <Modal.Title>
                    <i className="bi bi-envelope-exclamation me-2"></i>
                    Last Will
                </Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {loading && (
                    <div className="text-center my-3">
                        <Spinner animation="border" variant="primary" />
                    </div>
                )}

                {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
                {success && <Alert variant="success" dismissible onClose={() => setSuccess('')}>{success}</Alert>}

                <p className="text-muted small">
                    Your last will message will be sent to all connected clients if your connection drops unexpectedly.
                </p>

                <Form onSubmit={handleSave}>
                    <Form.Group className="mb-3">
                        <Form.Label>Message</Form.Label>
                        <Form.Control
                            as="textarea"
                            rows={3}
                            placeholder="Enter your last will message..."
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            maxLength={1024}
                            disabled={loading}
                        />
                        <Form.Text className="text-muted">
                            {message.length}/1024 characters
                        </Form.Text>
                    </Form.Group>

                    <div className="d-flex gap-2">
                        <Button
                            variant="primary"
                            type="submit"
                            disabled={loading || !message.trim()}
                        >
                            {currentLastWill ? 'Update' : 'Set'} Last Will
                        </Button>

                        {currentLastWill && (
                            <Button
                                variant="outline-danger"
                                onClick={handleDelete}
                                disabled={loading}
                            >
                                Delete
                            </Button>
                        )}
                    </div>
                </Form>

                {currentLastWill && (
                    <div className="mt-3 p-2 bg-light rounded">
                        <small className="text-muted">Current last will:</small>
                        <p className="mb-0 mt-1">{currentLastWill.message}</p>
                    </div>
                )}
            </Modal.Body>
        </Modal>
    );
}

export { LastWillModal };
