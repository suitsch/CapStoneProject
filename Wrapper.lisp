(ql:quickload "drakma")

(defparameter *server-url* "http://localhost:5000/send")

(defparameter *sessions* (make-hash-table :test 'equal))
(defparameter *session-id* nil)

(defun Decidio-help ()
  "Display a list of available Decidio commands and their descriptions."
  (format t "~%==================================~%")
  (format t "        Decidio Command Help~%")
  (format t "==================================~%~%")

  ;; SESSION MANAGEMENT
  (format t "Session Management:~%")
  (format t "  (create-session \"A\")~%")
  (format t "      → Creates a new session or switches to it.~%")
  (format t "  (switch-session \"A\")~%")
  (format t "      → Switches the active session to an existing one.~%")
  (format t "  (list-sessions)~%")
  (format t "      → Lists all locally known sessions.~%~%")

  ;; MODEL / GRAPH
  (format t "Model and Graph Operations:~%")
  (format t "  (defmodel \"root\")~%")
  (format t "      → Defines the root node of the model graph.~%")
  (format t "  (add-child \"child\" \"parent\")~%")
  (format t "      → Adds a new node and links it to a parent.~%")
  (format t "  (clear-graph)~%")
  (format t "      → Clears all nodes and links in the session's graph.~%~%")

  ;; INVITES & MEMBERSHIP
  (format t "Invitations & Membership:~%")
  (format t "  (invite :num X :from \"node\")~%")
  (format t "      → Sends X invites from a given node (default: root).~%")
  (format t "  (received \"id\"), (received '(id1 id2 ...))~%")
  (format t "      → Marks invitation(s) as received by node(s).~%")
  (format t "  (accepted \"id\"), (accepted '(id1 id2 ...))~%")
  (format t "      → Marks membership acceptance by node(s).~%")
  (format t "  (confer 5 \"member\")~%")
  (format t "      → Grants a member additional invite tokens.~%")
  (format t "  (leaves \"id\") or (leaves '(id1 id2 ...))~%")
  (format t "      → Marks member(s) as leaving the system.~%~%")

  ;; USAGE EVENTS
  (format t "Usage Tracking:~%")
  (format t "  (usage :member \"id\" :action \"foo\")~%")
  (format t "      → Sends a usage event for a member or :all.~%~%")

  ;; SIMULATION
  (format t "Simulation Controls:~%")
  (format t "  (simulate)~%")
  (format t "      → Starts automatic simulation of invites/memberships.~%")
  (format t "  (stop-simulation)~%")
  (format t "      → Stops the running simulation.~%~%")

  ;; REPL PIPE
  (format t "Manual Command Interface:~%")
  (format t "  (repl-send-to-server)~%")
  (format t "      → Opens a raw REPL to send text directly to backend.~%~%")

  ;; TIP
  (format t "Tip:~%  After switching sessions, view the graph at:~%")
  (format t "    http://localhost:5173/?sessionId=<session-name>~%")
  (format t "~%==============================~%")
  (values))



(defun send-to-server (input)
  (let ((payload (if *session-id*
                     (format nil "~a|~a" *session-id* input)
                     input)))
    (drakma:http-request *server-url*
                         :method :post
                         :content (flexi-streams:string-to-octets payload)
                         :content-type "text/plain")))


(defparameter *session-id* nil)

(defparameter *sessions* (make-hash-table :test 'equal))
(defparameter *session-id* nil)

(defun create-session (&optional name)
  "Create or switch to a new session. Stores it in *sessions* and informs the server."
  (let ((id (or name (format nil "~8,'0x" (random (expt 16 8)))))) 
    ;; Store locally
    (setf (gethash id *sessions*) t)
    (setf *session-id* id)
    ;; Notify backend
    (send-to-server (format nil "~a|create-session" id))
    (format t "Created and switched to session ~a~%" id)
    id))

;; Examples:
;; (create-session)          ; Creates a new session with random ID
;; (create-session "session1") ; Creates or switches to session named "session1"

(defun switch-session (id)
  "Switch the current session to an existing one by ID."
  (if (gethash id *sessions*)
      (progn
        (setf *session-id* id)
        (format t "Switched to existing session ~a~%" id)
        id)
      (progn
        (format t "Session ~a not found.~%" id)
        nil)))

;; Examples:
;; (switch-session "session1") ; Switches to session named "session1"

(defun list-sessions ()
  "Prints all existing sessions."
  (maphash (lambda (k v)
             (declare (ignore v))
             (format t "Session: ~a~%" k))
           *sessions*)
  (hash-table-count *sessions*))


(defun defmodel (name)
  (send-to-server (format nil "add-root ~a" name)))

;; Examples:
;; (defmodel "root")          ; Create a root node named "root"
;; (defmodel "main-network")  ; Create a model called "main-network"

(defun invite (&key (num 1) (from "root"))
  (send-to-server (format nil "invite ~a ~a" num from)))

;; Examples:
;; (invite)                            ; 1 invite from "root"
;; (invite :num 3)                     ; 3 invites from "root"
;; (invite :from "alice")              ; 1 invite from "alice"
;; (invite :num 5 :from "sam")         ; 5 invites from "sam"

(defun received (inv)
  (cond
    ((listp inv)
     (dolist (i inv)
       (send-to-server (format nil "invite-received ~a" i))))
    (t
     (send-to-server (format nil "invite-received ~a" inv)))))

;; Examples:
;; (received "n1")                      ; Single invite received
;; (received '(n1 n2 n3))               ; Multiple invites (list)
;; (received '("n12" "n13" "n14"))      ; Multiple IDs as strings

(defun accepted (inv)
  (cond
    ((listp inv)
     (dolist (i inv)
       (send-to-server (format nil "membership-active ~a" i))))
    (t
     (send-to-server (format nil "membership-active ~a" inv)))))

;; Examples:
;; (accepted "i1")                      ; Single invite accepted
;; (accepted '(i1 i2 i3))               ; Multiple accepted
;; (accepted '("u4" "u5" "u6"))         ; String IDs accepted

(defun usage (&key member action)
  (send-to-server (format nil "usage ~a ~a" member action)))

;; Examples:
;; (usage :member "root" :action "opened-app")
;; (usage :member "sam" :action "created-list")
;; (usage :member "user42" :action "shared-list")
;; (usage :member :all :action "opened-app")   ; broadcast action

(defun confer (num member)
  (send-to-server (format nil "confer ~a ~a" num member)))

;; Example:
;; (confer 5 "sam")          ; Give Sam 5 invites

(defun leaves (member)
  (cond
    ((listp member)
     (dolist (m member)
       (send-to-server (format nil "leaves ~a" m))))
    (t
     (send-to-server (format nil "leaves ~a" member)))))

;; Examples:
;; (leaves "sam")                        ; Single member leaves
;; (leaves '(sam bill amy))              ; Multiple members leave
;; (leaves '("u1" "u2" "u3"))            ; Remove by ID strings

(defun clear-graph ()
  (send-to-server "clear"))

;; Examples:
;; (clear-graph)    ; Clears the current session's graph

(defun repl-send-to-server ()
  (loop
     (format t "~%> ")
     (finish-output)
     (let ((input (read-line)))
       (handler-case
           (send-to-server input)
         (error (e)
           (format t "Error: ~a~%" e)))
       (when (string= input "exit")
         (format t "Exiting REPL.~%")
         (return)))))

(defun simulate ()
  (send-to-server "(simulate)"))

;; Examples:
;; (simulate)    ; Starts automatic simulation

(defun stop-simulation ()
  (send-to-server "(stop)"))

;; Examples:
;; (stop-simulation)    ; Stops the simulation

(defun add-child (child-id parent-id) 
  (send-to-server (format nil "add-child ~a ~a" child-id parent-id)))

;; Examples:
;; (add-child "child1" "root")         ; Adds child1 under root
;; (add-child "nodeA" "parentNode")    ; Adds nodeA under parentNode
